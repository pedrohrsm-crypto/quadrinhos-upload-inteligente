import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { databaseFile } from "@/lib/config";
import { abrirBanco, type BancoDeDados } from "@/lib/db/conexao";
import { criarVersao, enviarRevisao, gravarPaginas, obterEpisodio, obterVersao } from "@/lib/db/repositorio";
import type { PaginaEntrada, PaginaLida } from "@/lib/db/tipos";

/**
 * Moderação sobre o seed do e2e (playwright.config.ts semeia `./.e2e-data` antes do build).
 * O teste abre o mesmo SQLite (WAL) só para achar ids e, se preciso, preparar revisões; a decisão passa pela interface.
 * Faróis do Vale Seco ep. 1: v1 publicada, v2 recusada, v3 em moderação. Robôs de Jardim ep. 1: v1 publicada.
 */
const BASE = `http://127.0.0.1:${Number(process.env.PORT ?? 3100)}`;

function comBanco<T>(fazer: (db: BancoDeDados) => T): T {
  const db = abrirBanco(databaseFile({ DATA_DIR: "./.e2e-data" } as unknown as NodeJS.ProcessEnv));
  try {
    return fazer(db);
  } finally {
    db.close();
  }
}

function episodioPorTitulo(db: BancoDeDados, titulo: string): number {
  const linha = db.prepare("SELECT id FROM episodio WHERE titulo = ?").get(titulo) as { id: number } | undefined;
  if (!linha) throw new Error(`o seed deveria ter o episódio "${titulo}"`);
  return linha.id;
}

function paraEntrada(p: PaginaLida): PaginaEntrada {
  return {
    numero: p.numero,
    arteCaminho: p.arteCaminho,
    largura: p.largura,
    altura: p.altura,
    camadas: p.camadas,
    paineis: p.paineis.map(({ ordem, yInicio, altura, arteCaminho, camadas }) => ({ ordem, yInicio, altura, arteCaminho, camadas })),
  };
}

/** Arte e painéis da página 2 redesenhada do seed (`.../ep01/revisao/`), que já existem no armazenamento. */
const ARTE_REVISADA = "seed/farois-do-vale-seco/ep01/revisao/002.png";
const PAINEL_REVISADO = "seed/farois-do-vale-seco/ep01/revisao/paineis/002_1.webp";

/**
 * Revisão pendente do episódio: a do seed, se ainda estiver na fila; senão (nova tentativa do teste) cria uma
 * a partir da publicada, com a página 2 trocada pela arte revisada. Mantém os balões do episódio.
 */
function revisaoPendente(db: BancoDeDados, episodioId: number, nota: string): { versaoId: number; numero: number } {
  const pendente = obterEpisodio(db, episodioId)?.versoes.find((v) => v.estado === "em_moderacao");
  if (pendente) return { versaoId: pendente.id, numero: pendente.numero };
  const publicada = obterVersao(db, obterEpisodio(db, episodioId)?.versaoPublicadaId ?? 0);
  if (!publicada) throw new Error(`episódio ${episodioId} deveria estar publicado`);
  const paginas = publicada.paginas.map(paraEntrada).map((p) =>
    p.numero === 2 ? { ...p, arteCaminho: ARTE_REVISADA, paineis: p.paineis.map((pn) => ({ ...pn, arteCaminho: PAINEL_REVISADO })) } : p,
  );
  const versaoId = criarVersao(db, { episodioId, notaDoAutor: nota });
  gravarPaginas(db, versaoId, { paginas, capaCaminho: publicada.versao.capaCaminho });
  enviarRevisao(db, versaoId);
  return { versaoId, numero: obterVersao(db, versaoId)!.versao.numero };
}

async function definirPapel(context: BrowserContext, papel: "autor" | "moderador"): Promise<void> {
  await context.addCookies([{ name: "papel", value: papel, url: BASE }]);
}

async function srcDaArte(page: Page): Promise<string[]> {
  return page.locator('[data-camada="arte"]').evaluateAll((els) => els.map((e) => decodeURIComponent((e as HTMLImageElement).src)));
}

test.describe("guarda de papel", () => {
  test("API de moderação responde 403 para o papel autor (e sem cookie) e não muda nada", async ({ playwright }) => {
    const { versaoId } = comBanco((db) => revisaoPendente(db, episodioPorTitulo(db, "A primeira luz"), "e2e: guarda"));
    const semCookie = await playwright.request.newContext({ baseURL: BASE });
    const autor = await playwright.request.newContext({ baseURL: BASE, extraHTTPHeaders: { Cookie: "papel=autor" } });
    const moderador = await playwright.request.newContext({ baseURL: BASE, extraHTTPHeaders: { Cookie: "papel=moderador" } });

    for (const [quem, ctx] of [["sem cookie", semCookie], ["autor", autor]] as const) {
      expect((await ctx.get("/api/moderacao")).status(), quem).toBe(403);
      for (const corpo of [{ acao: "aprovar" }, { acao: "recusar", justificativa: "Justificativa longa o bastante." }]) {
        const r = await ctx.post(`/api/moderacao/${versaoId}`, { data: corpo });
        expect(r.status(), `${quem} ${corpo.acao}`).toBe(403);
        expect(await r.json()).toMatchObject({ codigo: "SEM_PERMISSAO" });
      }
    }
    expect(comBanco((db) => obterVersao(db, versaoId)?.versao.estado)).toBe("em_moderacao");

    const fila = await moderador.get("/api/moderacao");
    expect(fila.status()).toBe(200);
    expect(((await fila.json()) as { fila: { versaoId: number }[] }).fila.map((i) => i.versaoId)).toContain(versaoId);
    // Formulário de outro site (sem JSON) não decide; recusa curta é 400.
    expect((await moderador.post(`/api/moderacao/${versaoId}`, { form: { acao: "aprovar" } })).status()).toBe(415);
    expect((await moderador.post(`/api/moderacao/${versaoId}`, { data: { acao: "recusar", justificativa: "curta" } })).status()).toBe(400);
    expect(comBanco((db) => obterVersao(db, versaoId)?.versao.estado)).toBe("em_moderacao");
    await Promise.all([semCookie.dispose(), autor.dispose(), moderador.dispose()]);
  });

  test("papel autor vê a tela restrita, sem fila nem formulário", async ({ page, context }) => {
    const { versaoId } = comBanco((db) => revisaoPendente(db, episodioPorTitulo(db, "A primeira luz"), "e2e: tela"));
    await definirPapel(context, "autor");
    for (const caminho of ["/moderacao", `/moderacao/${versaoId}`]) {
      await page.goto(caminho);
      await expect(page.getByRole("heading", { name: "Acesso restrito" }), caminho).toBeVisible();
      await expect(page.getByRole("heading", { name: "Fila de moderação" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Recusar" })).toHaveCount(0);
    }
  });
});

test("moderador recusa: sem justificativa dá erro visível; com justificativa sai da fila e o autor vê", async ({ page }) => {
  const { episodioId, versaoId, numero } = comBanco((db) => {
    const episodioId = episodioPorTitulo(db, "A primeira luz");
    return { episodioId, ...revisaoPendente(db, episodioId, "e2e: recusa") };
  });

  // Troca de papel pela interface: o link "Papel" do menu.
  await page.goto("/moderacao");
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Papel" }).click();
  await page.getByRole("button", { name: /Entrar como moderador/ }).click();
  await expect(page).toHaveURL(/\/moderacao$/);
  await expect(page.getByRole("heading", { name: "Fila de moderação" })).toBeVisible();

  await page.getByRole("link", { name: `Revisar versão ${numero} de Faróis do Vale Seco` }).click();
  await expect(page).toHaveURL(new RegExp(`/moderacao/${versaoId}$`));
  // Lado a lado: a página 2 mudou (arte redesenhada), a 1 não.
  const comparacao = page.getByRole("list", { name: "Páginas: publicada e revisão lado a lado" });
  await expect(comparacao.locator('[data-mudou="sim"]').getByRole("heading")).toContainText(["Página 2"]);
  await expect(comparacao.getByText("Arte trocada")).toBeVisible();
  await expect(comparacao.getByRole("img", { name: "Versão publicada, página 2" })).toBeVisible();
  await expect(comparacao.getByRole("img", { name: "Revisão, página 2" })).toBeVisible();

  const formulario = page.getByRole("form", { name: `Decisão sobre a versão ${numero}` });
  const justificativa = formulario.getByLabel(/Justificativa da recusa/);
  await formulario.getByRole("button", { name: "Recusar" }).click();
  // Espera a resposta desta tentativa: o alerta da anterior já estaria na tela e o campo remonta com o texto devolvido.
  await expect(formulario).toHaveAttribute("data-tentativa", "1");
  await expect(formulario.getByRole("alert")).toContainText("pelo menos 10 caracteres");
  // O erro VISÍVEL (selo com ícone e palavra), não só a cópia de 1 px para o leitor de tela.
  await expect(formulario.getByText(/ERRO · .*pelo menos 10 caracteres/)).toBeVisible();
  expect((await formulario.getByText(/ERRO · .*pelo menos 10 caracteres/).boundingBox())!.width).toBeGreaterThan(100);
  await expect(formulario.getByRole("alert")).toHaveCount(1); // um só alerta...
  await expect(formulario.getByRole("alert")).toContainText(/^ERRO · .*pelo menos 10 caracteres/); // ...e é o próprio erro visível
  await expect(justificativa).toHaveAttribute("aria-invalid", "true");

  await justificativa.fill("curta");
  await formulario.getByRole("button", { name: "Recusar" }).click();
  await expect(formulario).toHaveAttribute("data-tentativa", "2");
  await expect(formulario.getByRole("alert")).toContainText("pelo menos 10 caracteres");
  await expect(justificativa).toHaveValue("curta"); // o texto digitado não some
  expect(comBanco((db) => obterVersao(db, versaoId)?.versao.estado)).toBe("em_moderacao");

  const texto = "As cores da página 2 destoam do resto do episódio; mantenha a paleta original.";
  await justificativa.fill(texto);
  await formulario.getByRole("button", { name: "Recusar" }).click();
  await expect(page).toHaveURL(/\/moderacao\?decidida=/);
  await expect(page.getByRole("status")).toContainText(`Versão ${numero} de Faróis do Vale Seco · Episódio 1 recusada`);
  await expect(page.locator(`[data-versao="${versaoId}"]`)).toHaveCount(0);

  // O autor vê o estado e a justificativa (a desta recusa e a da recusa do seed).
  await page.goto(`/papel?voltar=/moderacao/estado/${episodioId}`);
  await page.getByRole("button", { name: /Entrar como autor/ }).click();
  await expect(page).toHaveURL(new RegExp(`/moderacao/estado/${episodioId}$`));
  await expect(page.getByLabel(`Justificativa da recusa da versão ${numero}`)).toHaveText(texto);
  await expect(page.getByLabel("Justificativa da recusa da versão 2")).toContainText("006_ENG.png");
  await expect(page.locator('[data-estado="publicada"]')).toContainText("Versão 1");
});

test("moderador aprova outra revisão: o leitor passa a mostrar a versão nova", async ({ page, context }) => {
  const { episodioId, versaoId, numero } = comBanco((db) => {
    const episodioId = episodioPorTitulo(db, "Sementes");
    return { episodioId, ...revisaoPendente(db, episodioId, "e2e: aprovação") };
  });

  await page.goto(`/ler/${episodioId}`);
  const antes = await srcDaArte(page);
  expect(antes.length).toBeGreaterThan(0);
  expect(antes.some((s) => s.includes(PAINEL_REVISADO))).toBe(false);

  await definirPapel(context, "moderador");
  await page.goto("/moderacao");
  await page.getByRole("link", { name: `Revisar versão ${numero} de Robôs de Jardim` }).click();
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page.getByRole("status")).toContainText(`Versão ${numero} de Robôs de Jardim · Episódio 1 aprovada`);
  await expect(page.locator(`[data-versao="${versaoId}"]`)).toHaveCount(0);

  await page.goto(`/ler/${episodioId}`);
  const depois = await srcDaArte(page);
  expect(depois.some((s) => s.includes(PAINEL_REVISADO))).toBe(true);
  expect(depois.length).toBe(antes.length);

  await page.goto(`/moderacao/estado/${episodioId}`);
  await expect(page.locator('[data-estado="aprovada"]')).toContainText(`Versão ${numero}`);
  await expect(page.locator('[data-estado="substituida"]').first()).toBeVisible();
});

test("360 px: a comparação lado a lado não rola na horizontal e os quadros empilham", async ({ page, context }) => {
  const { versaoId } = comBanco((db) => revisaoPendente(db, episodioPorTitulo(db, "A primeira luz"), "e2e: 360 px"));
  await definirPapel(context, "moderador");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/moderacao/${versaoId}`);
  await expect(page.getByRole("button", { name: "Aprovar e publicar" })).toBeVisible();
  const larguras = await page.evaluate(() => ({ rolavel: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
  expect(larguras.rolavel).toBeLessThanOrEqual(larguras.janela);

  // Os dois quadros da primeira página ficam um embaixo do outro (mesma coluna, o segundo abaixo do primeiro).
  const quadros = page.getByRole("list", { name: "Páginas: publicada e revisão lado a lado" }).locator("figure").first();
  const publicada = await quadros.boundingBox();
  const revisao = await page.getByRole("list", { name: "Páginas: publicada e revisão lado a lado" }).locator("figure").nth(1).boundingBox();
  expect(publicada).not.toBeNull();
  expect(revisao).not.toBeNull();
  expect(Math.abs(revisao!.x - publicada!.x)).toBeLessThan(2);
  expect(revisao!.y).toBeGreaterThan(publicada!.y + publicada!.height - 1);
});

test("1280 px: publicada e revisão lado a lado, um ao lado do outro", async ({ page, context }) => {
  const { versaoId } = comBanco((db) => revisaoPendente(db, episodioPorTitulo(db, "A primeira luz"), "e2e: 1280 px"));
  await definirPapel(context, "moderador");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/moderacao/${versaoId}`);
  const figuras = page.getByRole("list", { name: "Páginas: publicada e revisão lado a lado" }).locator("figure");
  const publicada = await figuras.nth(0).boundingBox();
  const revisao = await figuras.nth(1).boundingBox();
  expect(revisao!.x).toBeGreaterThan(publicada!.x + publicada!.width - 1);
  expect(Math.abs(revisao!.y - publicada!.y)).toBeLessThan(2);
});

test("fila em tabela: cabeçalho semântico (th scope=col) e linhas de 3rem; a 360 px a página não rola", async ({ page, context }) => {
  comBanco((db) => revisaoPendente(db, episodioPorTitulo(db, "A primeira luz"), ""));
  await definirPapel(context, "moderador");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/moderacao");
  const tabela = page.getByRole("table", { name: "Revisões pendentes" });
  const cabecalhos = tabela.locator("thead th");
  expect(await cabecalhos.count()).toBeGreaterThan(0);
  expect(await cabecalhos.evaluateAll((ths) => ths.every((th) => th.getAttribute("scope") === "col"))).toBe(true);
  const linhas = tabela.locator("tbody tr");
  expect(await linhas.count()).toBeGreaterThan(0);
  const medidas = await linhas.evaluateAll((trs) =>
    trs.map((tr) => ({ altura: tr.getBoundingClientRect().height, comNota: (tr.textContent ?? "").includes("Nota do autor") })),
  );
  for (const { altura, comNota } of medidas) {
    expect(altura).toBeGreaterThanOrEqual(48);
    // Sem a segunda linha da nota do autor, a linha é exatamente de 3rem.
    if (!comNota) expect(altura).toBeLessThanOrEqual(48.5);
  }

  // A região da tabela não rola: a 1280 px e, empilhada em cartões, a 360 px (coluna "Páginas" e todas as outras inteiras).
  const regiao = page.getByRole("region", { name: "Revisões pendentes" });
  expect(await regiao.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  // No desktop o cabeçalho é a tabela de verdade: os rótulos de célula só existem na pilha de cartões.
  expect(await tabela.locator("tbody tr").first().locator("td").evaluateAll((tds) => tds.every((td) => getComputedStyle(td, "::before").content === "none"))).toBe(true);

  await page.setViewportSize({ width: 768, height: 900 }); // tablet: a tabela de seis colunas não cabe, então também empilha
  await page.goto("/moderacao");
  expect(await regiao.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);

  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/moderacao");
  await expect(tabela).toBeVisible();
  const larguras = await page.evaluate(() => ({ rolavel: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
  expect(larguras.rolavel).toBeLessThanOrEqual(larguras.janela);
  expect(await regiao.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  // Nenhuma célula passa da borda da região (o "PÁGIN…" cortado do print) e cada uma diz de que coluna é.
  const celulas = await tabela.locator("tbody td").evaluateAll((tds, limite) => tds.map((td) => td.getBoundingClientRect().right <= limite + 0.5), (await regiao.boundingBox())!.x + (await regiao.boundingBox())!.width);
  expect(celulas.length).toBeGreaterThan(0);
  expect(celulas.every(Boolean)).toBe(true);
  const rotulos = await tabela.locator("tbody tr").first().locator("td").evaluateAll((tds) => tds.map((td) => getComputedStyle(td, "::before").content));
  expect(rotulos).toEqual(['"Episódio"', '"Versão"', '"Páginas"', '"Enviada em"', '"Mudanças"', '"Ação"']);
});

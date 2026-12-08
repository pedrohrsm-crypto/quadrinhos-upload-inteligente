import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { abrirBanco, type BancoDeDados } from "@/lib/db/conexao";
import {
  criarEpisodio,
  criarObra,
  criarVersao,
  enviarRevisao,
  gravarPaginas,
  obterEpisodio,
  publicarPrimeiraVersao,
} from "@/lib/db/repositorio";
import { PAINEIS_DO_LOTE_VALIDO, gerarFixtures } from "../../scripts/fixtures";

/** Mesmo DATA_DIR do servidor do Playwright (`playwright.config.ts`); o teste não depende do seed. */
const BANCO = path.resolve(".e2e-data", "app.db");

let db: BancoDeDados;
let fixtures: Awaited<ReturnType<typeof gerarFixtures>>;
const titulo = `Obra do autor ${Date.now()}`;
const episodios = {} as Record<"publicar" | "buraco" | "celular" | "revisao" | "barra" | "soltar" | "queda" | "alerta", number>;

test.beforeAll(async () => {
  fixtures = await gerarFixtures();
  db = abrirBanco(BANCO);
  const obraId = criarObra(db, { titulo, autorNome: "Coletivo Fictício" });
  episodios.publicar = criarEpisodio(db, { obraId, numero: 1, titulo: "Para publicar" });
  episodios.buraco = criarEpisodio(db, { obraId, numero: 2, titulo: "Com buraco" });
  episodios.celular = criarEpisodio(db, { obraId, numero: 3, titulo: "No celular" });
  episodios.revisao = criarEpisodio(db, { obraId, numero: 4, titulo: "Já publicado" });
  episodios.barra = criarEpisodio(db, { obraId, numero: 5, titulo: "Barra de envio" });
  episodios.soltar = criarEpisodio(db, { obraId, numero: 6, titulo: "Área de soltar" });
  episodios.queda = criarEpisodio(db, { obraId, numero: 7, titulo: "Queda de rede" });
  episodios.alerta = criarEpisodio(db, { obraId, numero: 8, titulo: "Revisão em moderação" });

  // Episódio que já tem versão publicada (para o fluxo de revisão), criado pelo repositório.
  const v1 = criarVersao(db, { episodioId: episodios.revisao });
  gravarPaginas(db, v1, {
    paginas: [
      {
        numero: 1,
        arteCaminho: "teste/001.png",
        largura: 800,
        altura: 1000,
        paineis: [{ ordem: 1, yInicio: 0, altura: 1000, arteCaminho: "teste/001_1.webp" }],
      },
    ],
  });
  publicarPrimeiraVersao(db, v1);

  // Episódio com revisão em moderação: a lista do autor mostra o selo ALERTA ao lado do texto longo (print `autor-lista-360-*`).
  const base = criarVersao(db, { episodioId: episodios.alerta });
  gravarPaginas(db, base, {
    paginas: [{ numero: 1, arteCaminho: "teste/001.png", largura: 800, altura: 1000, paineis: [{ ordem: 1, yInicio: 0, altura: 1000, arteCaminho: "teste/001_1.webp" }] }],
  });
  publicarPrimeiraVersao(db, base);
  // Com nota do autor, como a revisão do teste acima: a fila da moderação (moderacao.spec.ts) só exige linha de 3rem sem ela.
  const revisao = criarVersao(db, { episodioId: episodios.alerta, notaDoAutor: "Revisão preparada para o teste do selo." });
  gravarPaginas(db, revisao, {
    paginas: [{ numero: 1, arteCaminho: "teste/001.png", largura: 800, altura: 1000, paineis: [{ ordem: 1, yInicio: 0, altura: 1000, arteCaminho: "teste/001_1.webp" }] }],
  });
  enviarRevisao(db, revisao);
});

test.afterAll(() => {
  db.close();
});

const url = (id: number) => `/autor/episodios/${id}/enviar`;

async function escolher(page: Page, arquivos: string[]) {
  await page.getByLabel("Escolha as páginas, as camadas de balões e a capa").setInputFiles(arquivos);
}

async function semRolagemHorizontal(page: Page): Promise<{ rolagem: number; janela: number }> {
  return page.evaluate(() => ({ rolagem: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
}

/** Palavras de selo (ERRO, ALERTA, OK) que ocupam mais de uma linha: "ALER/TA" conta como quebrada. */
async function palavrasDeSeloQuebradas(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-selo]")).flatMap((selo) => {
      const palavra = Array.from(selo.children).find((c) => c.tagName === "SPAN");
      if (!palavra) return [];
      const faixa = document.createRange();
      faixa.selectNodeContents(palavra);
      const linhas = new Set(Array.from(faixa.getClientRects()).map((r) => Math.round(r.top)));
      return linhas.size > 1 ? [palavra.textContent ?? ""] : [];
    }),
  );
}

test("lote válido: pré-conferência sem erro, publica e o episódio aparece publicado com os painéis", async ({ page }) => {
  await page.goto(url(episodios.publicar));
  await expect(page.getByRole("button", { name: "Publicar episódio" })).toBeDisabled();

  await escolher(page, fixtures.valido);
  await expect(page.getByRole("heading", { name: "Pré-conferência" })).toBeVisible();
  await expect(page.getByText("4 páginas de arte")).toBeVisible();
  await expect(page.getByText(`Pelo menos ${PAINEIS_DO_LOTE_VALIDO} painéis`)).toBeVisible();
  await expect(page.getByText("Idiomas: Português, English")).toBeVisible();
  await expect(page.getByText("Erro:")).toHaveCount(0);
  await expect(page.locator('[data-selo="erro"]')).toHaveCount(0);
  // Cada página sem pendência leva o selo "OK" (ícone e palavra), e todo selo da tela tem os dois.
  const selosOk = page.locator('[data-selo="ok"]');
  await expect(selosOk).toHaveCount(4);
  for (const selo of await selosOk.all()) {
    await expect(selo).toContainText("OK");
    await expect(selo.locator("svg")).toBeVisible();
  }
  // Lista dos arquivos reconhecidos, em mono, com o papel de cada um.
  const reconhecidos = page.getByRole("list", { name: "Arquivos reconhecidos" });
  await expect(reconhecidos.getByRole("listitem")).toHaveCount(fixtures.valido.length);
  await expect(reconhecidos.getByRole("listitem").filter({ hasText: "001.png" })).toContainText("arte p.1");
  await expect(reconhecidos.getByRole("listitem").filter({ hasText: "001_ENG.png" })).toContainText("balões ENG p.1");
  await expect(reconhecidos.getByRole("listitem").filter({ hasText: "capa.png" })).toContainText("capa");
  expect(await reconhecidos.locator("code").first().evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/mono/i);
  // A página alta avisa que será cortada, no grupo da própria página.
  await expect(page.getByRole("listitem").filter({ hasText: "Página 3" }).getByText("será cortada em pelo menos 3 painéis")).toBeVisible();

  const publicar = page.getByRole("button", { name: "Publicar episódio" });
  await expect(publicar).toBeEnabled();
  await publicar.click();

  await expect(page.getByRole("heading", { name: "Episódio publicado" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(`Versão 1 publicada com 4 páginas e ${PAINEIS_DO_LOTE_VALIDO} painéis.`)).toBeVisible();

  const ep = obterEpisodio(db, episodios.publicar)!;
  expect(ep.versaoPublicadaId).not.toBeNull();
  expect(ep.versoes.map((v) => v.estado)).toEqual(["publicada"]);

  await page.goto("/autor");
  const obra = page.getByRole("region", { name: titulo });
  const linha = obra.getByRole("listitem").filter({ hasText: "Para publicar" });
  await expect(linha.getByText(`Publicado · ${PAINEIS_DO_LOTE_VALIDO} painéis`)).toBeVisible();
});

test("lote com buraco na numeração: publicar desabilitado e a mensagem aparece", async ({ page }) => {
  await page.goto(url(episodios.buraco));
  await escolher(page, fixtures.comBuraco);

  await expect(page.getByText("Falta a página 3")).toBeVisible();
  const publicar = page.getByRole("button", { name: "Publicar episódio" });
  await expect(publicar).toBeDisabled();
  const motivo = "Corrija os erros da conferência para poder publicar.";
  await expect(page.getByText(motivo)).toBeVisible();
  await expect(publicar).toHaveAccessibleDescription(motivo);
  expect(obterEpisodio(db, episodios.buraco)!.versoes).toHaveLength(0);

  // O erro é um selo com ícone e palavra (o teste lê o texto e o ícone, nunca a cor).
  const selo = page.locator('[data-selo="erro"]').filter({ hasText: "Falta a página 3" });
  await expect(selo).toContainText("ERRO");
  await expect(selo).toContainText("bloqueia: Falta a página 3");
  await expect(selo.locator("svg")).toBeVisible();
});

test("imagem que o navegador não consegue medir: o autor vê o alerta com o nome do arquivo", async ({ page }) => {
  await page.goto(url(episodios.buraco));
  await page.getByLabel("Escolha as páginas, as camadas de balões e a capa").setInputFiles([
    { name: "001.png", mimeType: "image/png", buffer: Buffer.from("não é uma imagem de verdade") },
  ]);
  await expect(page.getByRole("heading", { name: "Pré-conferência" })).toBeVisible();
  await expect(page.getByText('O navegador não conseguiu medir "001.png". A largura e a altura serão conferidas no servidor ao publicar.')).toBeVisible();

  // Com um lote que o navegador mede, o alerta some.
  await escolher(page, fixtures.comBuraco);
  await expect(page.getByText("Falta a página 3")).toBeVisible();
  await expect(page.getByText("O navegador não conseguiu medir")).toHaveCount(0);
});

test("a 360 px de largura não há rolagem horizontal (lista, envio e conferência com erro)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });

  await page.goto("/autor");
  await expect(page.getByRole("heading", { name: "Minhas obras" })).toBeVisible();
  let m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);

  await page.goto(url(episodios.celular));
  m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);

  await escolher(page, fixtures.valido);
  await expect(page.getByRole("heading", { name: "Pré-conferência" })).toBeVisible();
  m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);

  await escolher(page, fixtures.comBuraco);
  await expect(page.getByText("Falta a página 3")).toBeVisible();
  m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);
});

test("episódio já publicado: o botão vira revisão e a versão nova fica em moderação", async ({ page }) => {
  await page.goto(url(episodios.revisao));
  const botao = page.getByRole("button", { name: "Enviar revisão para moderação" });
  await expect(botao).toBeDisabled();
  await expect(page.getByRole("button", { name: "Publicar episódio" })).toHaveCount(0);

  await escolher(page, fixtures.valido);
  await page.getByLabel("Nota para o moderador (opcional)").fill("Cores novas na página 2.");
  await expect(botao).toBeEnabled();
  await botao.click();

  await expect(page.getByRole("heading", { name: "Revisão enviada para moderação" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(`Versão 2 com 4 páginas e ${PAINEIS_DO_LOTE_VALIDO} painéis aguarda a decisão do moderador.`)).toBeVisible();

  const ep = obterEpisodio(db, episodios.revisao)!;
  expect(ep.versoes.map((v) => [v.numero, v.estado])).toEqual([
    [2, "em_moderacao"],
    [1, "publicada"],
  ]);
  expect(ep.versoes[0]!.notaDoAutor).toBe("Cores novas na página 2.");
  expect(ep.versaoPublicadaId).toBe(ep.versoes[1]!.id);

  // Com a revisão pendente, a tela explica e não deixa enviar outra.
  await page.goto(url(episodios.revisao));
  await expect(page.getByText("A versão 2 já está em moderação.")).toBeVisible();
  await escolher(page, fixtures.valido);
  await expect(page.getByRole("button", { name: "Enviar revisão para moderação" })).toBeDisabled();
});

test("duas colunas a 1280 px (arquivos | conferência) e uma a 360 px, sem rolagem horizontal", async ({ page }) => {
  const colunas = async () => {
    const arquivos = await page.getByRole("region", { name: "Solte a pasta" }).boundingBox();
    const conferencia = await page.getByRole("region", { name: "Pré-conferência" }).boundingBox();
    expect(arquivos).not.toBeNull();
    expect(conferencia).not.toBeNull();
    return { arquivos: arquivos!, conferencia: conferencia! };
  };

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(url(episodios.celular));
  await escolher(page, fixtures.comBuraco);
  await expect(page.getByText("Falta a página 3")).toBeVisible();
  let c = await colunas();
  expect(c.conferencia.x).toBeGreaterThan(c.arquivos.x + c.arquivos.width - 1); // lado a lado
  expect(Math.abs(c.conferencia.y - c.arquivos.y)).toBeLessThanOrEqual(1); // começam na mesma altura
  let m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);

  await page.setViewportSize({ width: 360, height: 740 });
  c = await colunas();
  expect(Math.abs(c.conferencia.x - c.arquivos.x)).toBeLessThanOrEqual(1); // mesma coluna
  expect(c.conferencia.y).toBeGreaterThan(c.arquivos.y + c.arquivos.height - 1); // conferência abaixo
  m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);
});

test("soltar os arquivos na área faz a mesma pré-conferência do seletor", async ({ page }) => {
  await page.goto(url(episodios.soltar));
  const area = page.getByRole("region", { name: "Solte a pasta" });
  await expect(area.getByRole("heading", { name: "Solte a pasta" })).toBeVisible();

  const soltar = page.locator("[data-arrastando]");
  const dados = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1])], "001.png", { type: "image/png" }));
    dt.items.add(new File([new Uint8Array([1])], "capa.png", { type: "image/png" }));
    return dt;
  });
  await soltar.dispatchEvent("dragover", { dataTransfer: dados });
  await expect(soltar).toHaveAttribute("data-arrastando", "true");
  await soltar.dispatchEvent("drop", { dataTransfer: dados });
  await expect(soltar).toHaveAttribute("data-arrastando", "false");

  const reconhecidos = page.getByRole("list", { name: "Arquivos reconhecidos" });
  await expect(reconhecidos.getByRole("listitem")).toHaveCount(2);
  await expect(reconhecidos.getByRole("listitem").filter({ hasText: "capa.png" })).toContainText("capa");
  await expect(page.getByRole("heading", { name: "Pré-conferência" })).toBeVisible();
  await expect(page.getByText("1 páginas de arte")).toBeVisible();
});

test("barra segmentada do envio: um segmento por pedaço de 1 MiB e o texto do pedaço em mono", async ({ page }) => {
  // Segura o primeiro pedaço por um instante para a barra aparecer na tela.
  await page.route("**/api/uploads/*", async (rota) => {
    if (rota.request().method() === "PATCH") await new Promise((resolver) => setTimeout(resolver, 1500));
    await rota.continue();
  });
  await page.goto(url(episodios.barra));
  await escolher(page, fixtures.valido);
  await expect(page.getByRole("button", { name: "Publicar episódio" })).toBeEnabled();
  await page.getByRole("button", { name: "Publicar episódio" }).click();

  const barra = page.getByRole("progressbar");
  await expect(barra).toBeVisible();
  await expect(barra.locator("span")).toHaveCount(1); // arquivos de teste menores que 1 MiB: um pedaço
  await expect(barra).toHaveAttribute("aria-valuemax", "1");
  const texto = page.getByText(/^Enviando pedaço 1 de 1/);
  await expect(texto).toBeVisible();
  expect(await texto.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/mono/i);

  await expect(page.getByRole("heading", { name: "Episódio publicado" })).toBeVisible({ timeout: 90_000 });
});

test("a 360 px a palavra do selo não quebra (lista do autor e conferência com erro e alerta)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/autor");
  await expect(page.locator('[data-selo="alerta"]').first()).toBeVisible(); // o episódio com revisão em moderação
  expect(await palavrasDeSeloQuebradas(page)).toEqual([]);

  await page.goto(url(episodios.celular));
  await escolher(page, fixtures.comBuraco);
  await expect(page.getByText("Falta a página 3")).toBeVisible();
  await expect(page.locator('[data-selo="erro"]').first()).toBeVisible();
  await expect(page.locator('[data-selo="alerta"]').first()).toBeVisible();
  expect(await palavrasDeSeloQuebradas(page)).toEqual([]);
});

test("a 360 px o seletor de arquivo diz o estado inteiro, sem reticências (antes de escolher e depois)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(url(episodios.celular));
  const entrada = page.getByLabel("Escolha as páginas, as camadas de balões e a capa");
  const estado = page.getByText(/^Nenhum arquivo escolhido$/);
  await expect(estado).toBeVisible();
  // O texto do navegador ("Nenhum arquivo selecionado", que ele corta em "N…do") não ocupa lugar; o do estado cabe inteiro.
  expect(await estado.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await entrada.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);

  await escolher(page, fixtures.valido);
  const depois = page.getByText(`${fixtures.valido.length} arquivos escolhidos`, { exact: true });
  await expect(depois).toBeVisible();
  expect(await depois.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  const m = await semRolagemHorizontal(page);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);
});

test("queda de rede na mesma sessão: a tela diz \"Retomando do pedaço\" e o envio conclui", async ({ page }) => {
  // O primeiro PATCH cai (rede); o segundo, já depois de o cliente consultar o deslocamento, fica preso até o teste soltar.
  let patches = 0;
  let soltar!: () => void;
  const preso = new Promise<void>((resolver) => (soltar = resolver));
  await page.route("**/api/uploads/*", async (rota) => {
    if (rota.request().method() !== "PATCH") return rota.continue();
    patches++;
    if (patches === 1) return rota.abort("failed");
    if (patches === 2) await preso;
    return rota.continue();
  });
  await page.goto(url(episodios.queda));
  await escolher(page, fixtures.valido);
  await page.getByRole("button", { name: "Publicar episódio" }).click();

  const retomada = page.getByText(/^Retomando do pedaço 1 de 1/);
  await expect(retomada).toBeVisible({ timeout: 20_000 });
  expect(await retomada.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/mono/i);
  soltar();
  await expect(page.getByRole("heading", { name: "Episódio publicado" })).toBeVisible({ timeout: 90_000 });
  expect(patches).toBeGreaterThanOrEqual(2);
});

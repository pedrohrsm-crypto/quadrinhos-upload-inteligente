import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { abrirBanco, type BancoDeDados } from "@/lib/db/conexao";
import {
  criarEpisodio,
  criarObra,
  criarVersao,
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
const episodios = {} as Record<"publicar" | "buraco" | "celular" | "revisao", number>;

test.beforeAll(async () => {
  fixtures = await gerarFixtures();
  db = abrirBanco(BANCO);
  const obraId = criarObra(db, { titulo, autorNome: "Coletivo Fictício" });
  episodios.publicar = criarEpisodio(db, { obraId, numero: 1, titulo: "Para publicar" });
  episodios.buraco = criarEpisodio(db, { obraId, numero: 2, titulo: "Com buraco" });
  episodios.celular = criarEpisodio(db, { obraId, numero: 3, titulo: "No celular" });
  episodios.revisao = criarEpisodio(db, { obraId, numero: 4, titulo: "Já publicado" });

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

test("lote válido: pré-conferência sem erro, publica e o episódio aparece publicado com os painéis", async ({ page }) => {
  await page.goto(url(episodios.publicar));
  await expect(page.getByRole("button", { name: "Publicar episódio" })).toBeDisabled();

  await escolher(page, fixtures.valido);
  await expect(page.getByRole("heading", { name: "Pré-conferência" })).toBeVisible();
  await expect(page.getByText("4 páginas de arte")).toBeVisible();
  await expect(page.getByText(`Pelo menos ${PAINEIS_DO_LOTE_VALIDO} painéis`)).toBeVisible();
  await expect(page.getByText("Idiomas: Português, English")).toBeVisible();
  await expect(page.getByText("Erro:")).toHaveCount(0);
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
  await expect(page.getByRole("button", { name: "Publicar episódio" })).toBeDisabled();
  await expect(page.getByText("Corrija os erros da conferência para poder publicar.")).toBeVisible();
  expect(obterEpisodio(db, episodios.buraco)!.versoes).toHaveLength(0);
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

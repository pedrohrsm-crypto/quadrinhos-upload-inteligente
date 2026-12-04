import path from "node:path";
import { expect, test } from "@playwright/test";
import { abrirBanco, type BancoDeDados } from "@/lib/db/conexao";
import { criarEpisodio, criarObra, obterEpisodio } from "@/lib/db/repositorio";
import { PAINEIS_DO_LOTE_VALIDO, gerarFixtures } from "../../scripts/fixtures";

/**
 * Caminho inteiro, sem atalho pelo banco: o autor publica o lote pela tela e o leitor mostra o episódio.
 * Só a obra e o episódio vazio nascem pelo repositório (não há tela de cadastro de obra no MVP).
 */
const BANCO = path.resolve(".e2e-data", "app.db");

/** No lote válido, ENG existe só nas páginas 1 e 3: 1 + 3 painéis com camada ENG; PORT em todos. */
const PAINEIS_COM_ENG = 4;

let db: BancoDeDados;
let fixtures: Awaited<ReturnType<typeof gerarFixtures>>;
let episodioId: number;
const obraTitulo = `Obra ponta a ponta ${Date.now()}`;
const episodioTitulo = "Do envio ao leitor";

test.beforeAll(async () => {
  fixtures = await gerarFixtures();
  db = abrirBanco(BANCO);
  const obraId = criarObra(db, { titulo: obraTitulo, autorNome: "Coletivo Fictício" });
  episodioId = criarEpisodio(db, { obraId, numero: 1, titulo: episodioTitulo });
});

test.afterAll(() => {
  db.close();
});

test("autor publica o lote válido e o episódio aparece no leitor com os painéis e o idioma escolhido", async ({ page }) => {
  // Antes da publicação o leitor não conhece o episódio.
  expect((await page.goto(`/ler/${episodioId}`))?.status()).toBe(404);

  await page.goto(`/autor/episodios/${episodioId}/enviar`);
  await page.getByLabel("Escolha as páginas, as camadas de balões e a capa").setInputFiles(fixtures.valido);
  await expect(page.getByText("Idiomas: Português, English")).toBeVisible();
  const publicar = page.getByRole("button", { name: "Publicar episódio" });
  await expect(publicar).toBeEnabled();
  await publicar.click();
  await expect(page.getByRole("heading", { name: "Episódio publicado" })).toBeVisible({ timeout: 60_000 });
  expect(obterEpisodio(db, episodioId)?.versaoPublicadaId).not.toBeNull();

  // O leitor lista o episódio com a capa enviada e leva a ele pelo link.
  await page.goto("/ler");
  const lista = page.getByRole("list", { name: "Episódios publicados" });
  const cartao = lista.getByRole("link").filter({ hasText: obraTitulo });
  await expect(cartao).toHaveCount(1);
  await expect(cartao.getByRole("img", { name: `Capa de ${obraTitulo}, episódio 1: ${episodioTitulo}` })).toBeVisible();
  await cartao.click();
  await expect(page).toHaveURL(new RegExp(`/ler/${episodioId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${obraTitulo} · Episódio 1: ${episodioTitulo}`);

  const arte = page.locator('[data-camada="arte"]');
  const baloes = page.locator('[data-camada="baloes"]');
  const seletor = page.getByRole("navigation", { name: "Idioma dos balões" });

  // Sem idioma pedido: o primeiro disponível (Português), com camada em todos os painéis.
  await expect(arte).toHaveCount(PAINEIS_DO_LOTE_VALIDO);
  await expect(seletor.getByRole("link")).toHaveText(["Português", "English"]);
  await expect(seletor.getByRole("link", { name: "Português" })).toHaveAttribute("aria-current", "true");
  await expect(baloes).toHaveCount(PAINEIS_DO_LOTE_VALIDO);

  // O autor (leitor) escolhe English: só os painéis das páginas com ENG ganham camada, e a camada é a ENG.
  const ingles = seletor.getByRole("link", { name: "English" });
  await expect(ingles).toHaveAttribute("lang", "en");
  await ingles.click();
  await expect(page).toHaveURL(new RegExp(`/ler/${episodioId}\\?idioma=ENG$`));
  await expect(seletor.getByRole("link", { name: "English" })).toHaveAttribute("aria-current", "true");
  await expect(arte).toHaveCount(PAINEIS_DO_LOTE_VALIDO);
  await expect(baloes).toHaveCount(PAINEIS_COM_ENG);
  for (const src of await baloes.evaluateAll((els) => els.map((e) => decodeURIComponent((e as HTMLImageElement).src)))) {
    expect(src).toMatch(new RegExp(`/arquivos/episodios/${episodioId}/.+_ENG\\.png$`));
  }
  const alts = await arte.evaluateAll((els) => els.map((e) => (e as HTMLImageElement).alt));
  expect(alts.at(-1)).toContain(`painel ${PAINEIS_DO_LOTE_VALIDO} de ${PAINEIS_DO_LOTE_VALIDO}`);

  // Os painéis vêm do armazenamento de verdade, pela rota /arquivos.
  for (const img of [arte.nth(0), baloes.nth(0)]) {
    await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
});

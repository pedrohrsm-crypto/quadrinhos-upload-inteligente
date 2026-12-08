import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import Database from "better-sqlite3";
import { MENSAGEM_DEMO } from "@/lib/demo";

/**
 * Demonstração somente leitura (issue #28), no servidor do projeto "demo" do playwright.config.ts:
 * `npm run build:demo` gerou ./demo-data e o build com DEMO_SOMENTE_LEITURA=1; o servidor roda SEM a variável
 * (falha fechado pelo valor congelado no build, devolutiva do PR #29).
 * Todas as telas abrem com os dados do seed; nenhuma tentativa de escrita muda o banco ou os arquivos.
 */
const PASTA = path.resolve("./demo-data");
const FAIXA = /Demonstração somente leitura/;

function consultar<T>(fazer: (db: Database.Database) => T): T {
  const db = new Database(path.join(PASTA, "app.db"), { readonly: true, fileMustExist: true });
  try {
    return fazer(db);
  } finally {
    db.close();
  }
}

function listar(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(PASTA, path.join(e.parentPath, e.name)))
    .sort();
}

/** Linhas de cada tabela do banco e arquivos (caminho → sha256) da pasta da demo. */
function retrato(): { linhas: Record<string, number>; arquivos: Record<string, string> } {
  const linhas = consultar((db) => {
    const tabelas = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all() as string[];
    return Object.fromEntries(tabelas.map((t) => [t, db.prepare(`SELECT count(*) FROM "${t}"`).pluck().get() as number]));
  });
  const arquivos = Object.fromEntries(
    listar(PASTA).map((r) => [r, createHash("sha256").update(readFileSync(path.join(PASTA, r))).digest("hex")]),
  );
  return { linhas, arquivos };
}

const ids = () =>
  consultar((db) => ({
    farois: (db.prepare("SELECT id FROM episodio WHERE titulo = 'A primeira luz'").get() as { id: number }).id,
    emModeracao: (db.prepare("SELECT id FROM versao WHERE estado = 'em_moderacao'").get() as { id: number }).id,
  }));

let antes: ReturnType<typeof retrato>;
test.beforeAll(() => {
  antes = retrato();
  expect(antes.linhas).toMatchObject({ obra: 2, episodio: 3, versao: 4, pagina: 20 });
  expect(Object.keys(antes.arquivos)).toContain("MODO_DEMO");
});

test("início mostra a faixa de demonstração somente leitura", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("note")).toHaveText(/Demonstração somente leitura — rode localmente para enviar episódios\./);
});

test("/autor abre com as obras do seed, e o botão de publicar mostra a mensagem da demonstração", async ({ page }) => {
  await page.goto("/autor");
  await expect(page.getByRole("note")).toHaveText(FAIXA);
  await expect(page.getByRole("heading", { name: "Faróis do Vale Seco" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Robôs de Jardim" })).toBeVisible();

  await page.goto(`/autor/episodios/${ids().farois}/enviar`);
  const botao = page.getByRole("button", { name: "Enviar revisão para moderação" });
  await expect(botao).toBeDisabled();
  await expect(botao).toHaveAccessibleDescription(MENSAGEM_DEMO);
});

test("/moderacao (como moderador) mostra a fila do seed; aprovar devolve a mensagem da demonstração", async ({ page, context }) => {
  await context.addCookies([{ name: "papel", value: "moderador", url: "http://127.0.0.1" }]);
  await page.goto("/moderacao");
  await expect(page.getByRole("heading", { name: "Fila de moderação" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Revisões pendentes" }).locator("tbody tr")).toHaveCount(1);

  const { emModeracao } = ids();
  await page.goto(`/moderacao/${emModeracao}`);
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: FAIXA })).toHaveText(`ERRO · ${MENSAGEM_DEMO}`); // o alerta é o próprio erro visível do Campo
  await expect(page).toHaveURL(new RegExp(`/moderacao/${emModeracao}$`));
});

test("/ler e /ler/<id>?idioma=ENG abrem com as imagens do seed", async ({ page }) => {
  await page.goto("/ler");
  await expect(page.getByRole("img", { name: /Capa de Faróis do Vale Seco/ })).toBeVisible();

  await page.goto(`/ler/${ids().farois}?idioma=ENG`);
  const baloes = page.locator('[data-camada="baloes"]');
  expect(await baloes.count()).toBeGreaterThan(0);
  const primeiraArte = page.locator('[data-camada="arte"]').first();
  await expect(primeiraArte).toBeVisible();
  expect(await primeiraArte.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(decodeURIComponent((await baloes.first().getAttribute("src")) ?? "")).toMatch(/_ENG\.png$/);
});

test("as APIs que gravam devolvem 403 DEMO_SOMENTE_LEITURA", async ({ request }) => {
  const { farois, emModeracao } = ids();
  const pedidos = [
    request.post("/api/uploads", { data: { nome: "001.png", tamanho: 10, tipo: "image/png" } }),
    request.patch(`/api/uploads/${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`, {
      headers: { "Upload-Offset": "0", "Content-Type": "application/offset+octet-stream" },
      data: Buffer.from([1, 2, 3]),
    }),
    request.post(`/api/episodios/${farois}/publicar`, { data: { arquivos: [] } }),
    request.post(`/api/moderacao/${emModeracao}`, { headers: { Cookie: "papel=moderador" }, data: { acao: "aprovar" } }),
    request.post(`/api/moderacao/${emModeracao}`, {
      headers: { Cookie: "papel=moderador" },
      data: { acao: "recusar", justificativa: "Justificativa com mais de dez caracteres." },
    }),
  ];
  for (const r of await Promise.all(pedidos)) {
    expect(r.status(), r.url()).toBe(403);
    expect(await r.json()).toMatchObject({ erro: "DEMO_SOMENTE_LEITURA", codigo: "DEMO_SOMENTE_LEITURA" });
  }
});

test("trocar de papel (só cookie) continua funcionando na demonstração", async ({ page }) => {
  await page.goto("/papel");
  await page.getByRole("button", { name: /Entrar como moderador/ }).click();
  await expect(page).toHaveURL(/\/moderacao/);
  await expect(page.getByRole("heading", { name: "Fila de moderação" })).toBeVisible();
});

test.afterAll(() => {
  const depois = retrato();
  expect(depois.linhas).toEqual(antes.linhas);
  expect(Object.keys(depois.arquivos)).toHaveLength(Object.keys(antes.arquivos).length);
  expect(depois.arquivos).toEqual(antes.arquivos);
  for (const sobra of ["app.db-wal", "app.db-shm", "app.db-journal", "storage/uploads", "storage/envios"]) {
    expect(existsSync(path.join(PASTA, sobra)), sobra).toBe(false);
  }
  expect(existsSync(path.resolve("./.e2e-sem-dados")), "DATA_DIR do servidor demo não pode ser criado").toBe(false);
});

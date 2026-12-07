import { expect, test, type Page } from "@playwright/test";

/** Lê os episódios publicados na lista do leitor: título do link → id. Não depende do número de painéis. */
async function episodiosPublicados(page: Page): Promise<Record<string, number>> {
  await page.goto("/ler");
  const links = page.getByRole("list", { name: "Episódios publicados" }).getByRole("link");
  const achados: Record<string, number> = {};
  for (const link of await links.all()) {
    const href = (await link.getAttribute("href")) ?? "";
    achados[(await link.innerText()).replace(/\s+/g, " ").trim()] = Number(href.split("/").pop());
  }
  return achados;
}

const arte = (page: Page) => page.locator('[data-camada="arte"]');
const baloes = (page: Page) => page.locator('[data-camada="baloes"]');

async function idFarois(page: Page): Promise<number> {
  const id = Object.entries(await episodiosPublicados(page)).find(([nome]) => nome.includes("A primeira luz"))?.[1];
  if (!id) throw new Error("o episódio de demonstração 'A primeira luz' deveria estar publicado");
  return id;
}

test("/ler lista só os episódios publicados do seed", async ({ page }) => {
  const episodios = await episodiosPublicados(page);
  const nomes = Object.keys(episodios);
  expect(nomes.some((n) => n.includes("A primeira luz"))).toBe(true);
  expect(nomes.some((n) => n.includes("Sementes"))).toBe(true);
  expect(nomes.some((n) => n.includes("Maré de areia"))).toBe(false); // episódio 2 nunca foi publicado
  await expect(page.getByRole("img", { name: /Capa de Faróis do Vale Seco/ })).toBeVisible();
});

test("ENG mostra os painéis com as camadas ENG; ZHO troca as camadas", async ({ page }) => {
  const id = await idFarois(page);

  await page.goto(`/ler/${id}?idioma=ENG`);
  const total = await arte(page).count();
  expect(total).toBeGreaterThan(0);
  expect(await baloes(page).count()).toBe(total);
  for (const src of await baloes(page).evaluateAll((els) => els.map((e) => decodeURIComponent((e as HTMLImageElement).src)))) {
    expect(src).toMatch(/_ENG\.png/);
  }
  await expect(page.getByRole("link", { name: "English" })).toHaveAttribute("aria-current", "true");

  await page.getByRole("link", { name: "中文" }).click();
  await expect(page).toHaveURL(/idioma=ZHO/);
  await expect(page.getByRole("link", { name: "中文" })).toHaveAttribute("aria-current", "true");
  expect(await arte(page).count()).toBe(total);
  expect(await baloes(page).count()).toBe(total);
  const zho = await baloes(page).evaluateAll((els) => els.map((e) => decodeURIComponent((e as HTMLImageElement).src)));
  for (const src of zho) {
    expect(src).toMatch(/_ZHO\.png/);
    expect(src).not.toMatch(/_ENG\.png/);
  }
});

test("idioma inexistente cai no primeiro disponível; o seletor só mostra os idiomas do episódio", async ({ page }) => {
  const id = await idFarois(page);
  await page.goto(`/ler/${id}?idioma=XYZ`);
  await expect(page.getByRole("link", { name: "Português" })).toHaveAttribute("aria-current", "true");
  for (const src of await baloes(page).evaluateAll((els) => els.map((e) => decodeURIComponent((e as HTMLImageElement).src)))) {
    expect(src).toMatch(/_PORT\.png/);
  }

  // Robôs de Jardim só tem português e inglês: ESP e ZHO não aparecem e ZHO cai no português.
  const sementes = Object.entries(await episodiosPublicados(page)).find(([nome]) => nome.includes("Sementes"))?.[1];
  await page.goto(`/ler/${sementes}?idioma=ZHO`);
  const seletor = page.getByRole("navigation", { name: "Idioma dos balões" });
  await expect(seletor.getByRole("link")).toHaveText(["PT", "EN"]);
  await expect(seletor.getByRole("link", { name: "Português" })).toHaveAttribute("aria-current", "true");
});

test("episódio inexistente, não publicado ou id inválido dá 404", async ({ page }) => {
  for (const caminho of ["/ler/999999", "/ler/abc", "/ler/0", "/ler/1.5", "/ler/-1"]) {
    const r = await page.goto(caminho);
    expect(r?.status(), caminho).toBe(404);
  }
  const id = await idFarois(page);
  const cru = await page.request.get(`/ler/${id}?idioma=ENG&idioma=ZHO`);
  expect(cru.status()).toBe(200); // idioma repetido não derruba a página
});

test("360 px: sem rolagem horizontal; imagens com alt descritivo; lazy depois do 2º painel; imagens carregam", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const id = await idFarois(page);
  await page.goto(`/ler/${id}?idioma=ENG`);

  const imagens = arte(page);
  const n = await imagens.count();
  expect(n).toBeGreaterThan(2);
  for (let i = 0; i < n; i++) {
    const img = imagens.nth(i);
    expect(await img.getAttribute("loading"), `painel ${i + 1}`).toBe(i < 2 ? "eager" : "lazy");
    const alt = (await img.getAttribute("alt")) ?? "";
    expect(alt, `painel ${i + 1}`).toContain(`painel ${i + 1} de ${n}`);
    expect(alt).toContain("Faróis do Vale Seco");
  }
  for (const img of await baloes(page).all()) {
    expect(await img.getAttribute("loading")).toMatch(/^(eager|lazy)$/);
    expect((await img.getAttribute("alt")) ?? "").toMatch(/^Balões em English/);
  }

  // Os dois primeiros painéis (arte e balões) já carregaram de verdade pela rota /arquivos.
  for (const img of [imagens.nth(0), imagens.nth(1), baloes(page).nth(0)]) {
    await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }

  // Rola até o fim para carregar os preguiçosos e confere a largura da página inteira.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
  });
  const larguras = await page.evaluate(() => ({ rolavel: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
  expect(larguras.rolavel).toBeLessThanOrEqual(larguras.janela);
});

for (const tema of ["light", "dark"] as const) {
  test(`360 px, tema ${tema}: lista, leitor e não encontrado sem rolagem horizontal; pílula ativa marcada além da cor`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ colorScheme: tema });
    const id = await idFarois(page);
    for (const caminho of ["/ler", `/ler/${id}?idioma=ENG`, "/ler/999999"]) {
      await page.goto(caminho);
      const l = await page.evaluate(() => ({ rolavel: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
      expect(l.rolavel, `${caminho} (${tema})`).toBeLessThanOrEqual(l.janela);
    }

    await page.goto(`/ler/${id}?idioma=ENG`);
    const ativa = page.getByRole("navigation", { name: "Idioma dos balões" }).getByRole("link", { name: "English" });
    await expect(ativa).toHaveText("EN");
    await expect(ativa).toHaveAttribute("aria-current", "true");
    await expect(ativa.locator("svg")).toHaveCount(1); // marca de seleção: o estado não depende só da cor
    expect(await ativa.evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe("underline");
    const inativa = page.getByRole("navigation", { name: "Idioma dos balões" }).getByRole("link", { name: "中文" });
    await expect(inativa).toHaveText("中文");
    await expect(inativa).not.toHaveAttribute("aria-current", /.*/);
    await expect(inativa.locator("svg")).toHaveCount(0);
    // WCAG 2.5.3 (Label in Name): o nome acessível de cada pílula contém o código visível.
    const pilulas = page.getByRole("navigation", { name: "Idioma dos balões" }).getByRole("link");
    for (const p of await pilulas.all()) {
      const visivel = (await p.innerText()).trim();
      expect((await p.getAttribute("aria-label")) ?? "", `pílula ${visivel}`).toContain(visivel);
    }
    for (const pilula of [ativa, inativa]) {
      const caixa = await pilula.boundingBox();
      expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(43.9); // alvo de 2,75rem
    }
  });
}

test.describe("rota /arquivos", () => {
  test("serve a arte do seed com tipo e cache", async ({ request }) => {
    const r = await request.get("/arquivos/seed/farois-do-vale-seco/ep01/001.png");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("image/png");
    expect(r.headers()["cache-control"]).toBe("public, max-age=300");
    expect((await r.body()).subarray(1, 4).toString()).toBe("PNG");
  });

  // `//` no meio da URL é normalizado pelo Next antes da rota (vira a chave válida); o segmento vazio é testado na unidade.
  test("chaves maliciosas nunca devolvem 200", async ({ request }) => {
    const maliciosas = [
      "/arquivos/..%2f..%2fapp.db",
      "/arquivos/%2e%2e/%2e%2e/app.db",
      "/arquivos/seed/%2e%2e/%2e%2e/app.db",
      "/arquivos/seed/..%2f..%2f..%2fapp.db",
      "/arquivos/%2fetc%2fpasswd",
      "/arquivos//etc/passwd",
      "/arquivos/uploads/qualquer.png",
      "/arquivos/uploads/%2e%2e/app.db",
      "/arquivos/.env",
      "/arquivos/seed/farois-do-vale-seco/ep01/001.png%00.txt",
      "/arquivos/seed%5cfarois-do-vale-seco%5cep01%5c001.png",
      "/arquivos/app.db",
      "/arquivos",
    ];
    for (const caminho of maliciosas) {
      const r = await request.get(caminho);
      expect([400, 404], caminho).toContain(r.status());
      expect(await r.text(), caminho).not.toContain("SQLite format");
    }
  });
});

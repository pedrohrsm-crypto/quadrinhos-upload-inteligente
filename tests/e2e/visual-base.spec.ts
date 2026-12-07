import { expect, test } from "@playwright/test";

/**
 * Base visual do redesign (frente redesign-base, docs/GUIA_VISUAL.md): fontes do próprio site, alternância de tema com
 * cookie, `aria-current` na navegação, foco visível no teclado e menu inferior em 360 px.
 */
const PAPEL_CLARO = "rgb(251, 245, 234)"; // --cor-fundo claro (#FBF5EA)
const TINTA_ESCURO = "rgb(23, 19, 31)"; // --cor-fundo escuro (#17131F)

const fundoDoCorpo = (page: import("@playwright/test").Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("abrir / não faz nenhuma requisição a domínio externo e serve as fontes do próprio site", async ({ page, baseURL }) => {
  const origem = new URL(baseURL ?? "http://127.0.0.1").origin;
  const externas: string[] = [];
  const fontes: string[] = [];
  page.on("request", (r) => {
    const url = r.url();
    if (!url.startsWith("data:") && !url.startsWith("blob:") && new URL(url).origin !== origem) externas.push(url);
    if (/\.woff2(\?|$)/.test(url)) fontes.push(url);
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  expect(externas).toEqual([]);
  expect(fontes.length).toBeGreaterThan(0);
  for (const f of fontes) expect(new URL(f).origin).toBe(origem);
});

test("o tema padrão segue o sistema", async ({ browser, baseURL }) => {
  for (const [esquema, esperado] of [["light", PAPEL_CLARO], ["dark", TINTA_ESCURO]] as const) {
    const contexto = await browser.newContext({ baseURL, colorScheme: esquema });
    const page = await contexto.newPage();
    await page.goto("/");
    expect(await fundoDoCorpo(page), esquema).toBe(esperado);
    await contexto.close();
  }
});

test("o botão alterna o tema, grava o cookie `tema` e a escolha persiste no recarregamento", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ baseURL, colorScheme: "light" });
  const page = await contexto.newPage();
  await page.goto("/");
  expect(await fundoDoCorpo(page)).toBe(PAPEL_CLARO);

  await page.getByRole("button", { name: "Alternar tema claro ou escuro" }).click();
  expect(await fundoDoCorpo(page)).toBe(TINTA_ESCURO);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "escuro");
  const cookies = await contexto.cookies();
  expect(cookies.find((c) => c.name === "tema")?.value).toBe("escuro");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "escuro");
  expect(await fundoDoCorpo(page)).toBe(TINTA_ESCURO);

  // Em outra tela também, e voltar ao claro persiste do mesmo jeito.
  await page.goto("/papel");
  expect(await fundoDoCorpo(page)).toBe(TINTA_ESCURO);
  await page.getByRole("button", { name: "Alternar tema claro ou escuro" }).click();
  await page.reload();
  expect(await fundoDoCorpo(page)).toBe(PAPEL_CLARO);
  expect((await contexto.cookies()).find((c) => c.name === "tema")?.value).toBe("claro");
  await contexto.close();
});

test("a escolha gravada vale mais que o sistema (cookie claro com sistema escuro)", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ baseURL, colorScheme: "dark" });
  await contexto.addCookies([{ name: "tema", value: "claro", url: baseURL ?? "http://127.0.0.1" }]);
  const page = await contexto.newPage();
  await page.goto("/");
  expect(await fundoDoCorpo(page)).toBe(PAPEL_CLARO);
  await contexto.close();
});

test("aria-current=page só no link da rota atual da navegação", async ({ page }) => {
  const menu = page.getByRole("navigation", { name: "Principal" });
  await page.goto("/");
  await expect(menu.locator('[aria-current="page"]')).toHaveCount(0);
  for (const [rota, nome] of [["/autor", "Autor"], ["/moderacao", "Moderação"], ["/ler", "Leitor"], ["/papel", "Papel"]] as const) {
    await page.goto(rota);
    await expect(menu.getByRole("link", { name: nome })).toHaveAttribute("aria-current", "page");
    await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
  }
});

test("o foco do teclado é visível: anel de 3 px sólido, com afastamento de 2 px", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab"); // primeiro focável: a marca no topo
  const anel = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const css = getComputedStyle(el);
    return { texto: el.textContent, estilo: css.outlineStyle, largura: css.outlineWidth, afastamento: css.outlineOffset, cor: css.outlineColor };
  });
  expect(anel.texto).toMatch(/Quadrinhos/);
  expect(anel).toMatchObject({ estilo: "solid", largura: "3px", afastamento: "2px" });
  expect(anel.cor).not.toBe("rgba(0, 0, 0, 0)");

  // Percorre a navegação inteira e o botão de tema: todo alvo recebe o mesmo anel.
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    const largura = await page.evaluate(() => getComputedStyle(document.activeElement as HTMLElement).outlineWidth);
    expect(largura).toBe("3px");
  }
});

test("em 360 px o menu fica embaixo, com alvos de pelo menos 2,75rem, e a página não rola para os lados", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const links = page.getByRole("navigation", { name: "Principal" }).getByRole("link");
  await expect(links).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    const caixa = await links.nth(i).boundingBox();
    expect(caixa, `link ${i}`).not.toBeNull();
    expect(caixa!.height).toBeGreaterThanOrEqual(44);
    expect(caixa!.y + caixa!.height).toBeGreaterThan(740 - 70); // colado ao rodapé
  }
  const rolagem = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(rolagem).toBeLessThanOrEqual(0);
});

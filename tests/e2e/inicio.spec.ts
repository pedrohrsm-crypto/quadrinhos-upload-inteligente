import { expect, test } from "@playwright/test";

test("a página inicial abre com o título do portal", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Portal do autor" })).toBeVisible();
});

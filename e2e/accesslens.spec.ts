import { expect, test } from "@playwright/test";

test("loads the inaccessible sample and presents an audit score", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Load bundled sample" }).click();
  await expect(page.getByRole("textbox", { name: "HTML snippet" })).toHaveValue(/Spring community market/);
  await page.getByRole("button", { name: "Run accessibility audit" }).click();
  await expect(page.getByRole("heading", { name: "Page score" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("heading", { name: "Issues by severity" })).toBeVisible();
  await expect(page.getByText(/AI-suggested/).first()).toBeVisible();
});

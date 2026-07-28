import { expect, test } from "@playwright/test";

test("apre la home e mostra le due modalità", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Pixel Voice Chess" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Gioca contro il bot" })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Gioca online" })).toBeVisible();
  await expect(page.getByText(/voce non supportata|comandi vocali disponibili/i)).toBeVisible();

  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("link", { name: "Play against the bot" })).toBeVisible();
  await page.getByRole("link", { name: "Play against the bot" }).click();
  await expect(page.getByRole("heading", { name: "Challenge Stockfish" })).toBeVisible();
});

import { expect, test } from "@playwright/test";

test("partita bot: click, testo, risposta Stockfish e spiegazione", async ({
  page,
  isMobile
}) => {
  test.skip(Boolean(isMobile), "Il flusso motore completo viene eseguito una volta su desktop.");

  await page.goto("/bot");
  await page.getByRole("button", { name: "Inizia la partita" }).click();

  await expect(page.getByText("Motore pronto")).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Casella e2, pedone bianco", { exact: true }).click();
  await page.getByLabel("Casella e4, vuota", { exact: true }).click();
  await expect(page.getByRole("button", { name: "e4", exact: true })).toBeVisible();

  await expect(page.getByText("Tocca a te.")).toBeVisible({ timeout: 30_000 });
  await page.locator("#text-move").fill("cavallo in effe tre");
  await page.getByRole("button", { name: "Esegui" }).click();
  await expect(page.getByRole("button", { name: "Nf3", exact: true })).toBeVisible();

  await expect(page.getByText("Tocca a te.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Spiega", exact: true }).click();
  await expect(page.getByText(/^Perché .+\?$/)).toBeVisible({ timeout: 30_000 });
});

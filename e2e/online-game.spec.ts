import { expect, test, type Page } from "@playwright/test";

async function isMyTurn(page: Page): Promise<boolean> {
  return page.getByText("Tocca a te.", { exact: true }).isVisible().catch(() => false);
}

test("stanza online: invito, sincronizzazione e riconnessione dopo refresh", async ({
  page: hostPage,
  browser,
  isMobile
}) => {
  test.skip(Boolean(isMobile), "Il flusso multi-context viene eseguito una volta su desktop.");

  await hostPage.goto("/online");
  await hostPage.getByLabel("Il tuo nome").fill("Host");
  await hostPage.getByRole("button", { name: "Crea stanza privata" }).click();
  await expect(hostPage.getByText(/In attesa dell'avversario/)).toBeVisible({
    timeout: 15_000
  });
  const inviteUrl = hostPage.url();
  expect(inviteUrl).toMatch(/\/play\/[A-HJ-NP-Z2-9]{8,12}$/);

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await guestPage.goto(inviteUrl);
  await guestPage.getByLabel("Il tuo nome").fill("Guest");
  await guestPage.getByRole("button", { name: "Accetta invito" }).click();

  await expect(hostPage.getByText("Guest")).toBeVisible({ timeout: 15_000 });
  await expect(guestPage.getByText("Host")).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(async () => (await isMyTurn(hostPage)) || (await isMyTurn(guestPage)))
    .toBe(true);

  const hostMoves = await isMyTurn(hostPage);
  const mover = hostMoves ? hostPage : guestPage;
  const observer = hostMoves ? guestPage : hostPage;
  await mover.getByLabel("Casella e2, pedone bianco", { exact: true }).click();
  await mover.getByLabel("Casella e4, vuota", { exact: true }).click();

  await expect(
    observer.getByRole("button", { name: "e4", exact: true })
  ).toBeVisible({ timeout: 15_000 });

  await guestPage.reload();
  await expect(guestPage.getByText(/Stanza [A-HJ-NP-Z2-9]{8,12}/)).toBeVisible({
    timeout: 15_000
  });
  await expect(
    guestPage.getByRole("button", { name: "e4", exact: true })
  ).toBeVisible({ timeout: 15_000 });
  await expect(guestPage.getByText(/Server connesso/)).toBeVisible();

  await guestContext.close();
});

test("mostra un errore chiaro per un link invito malformato", async ({ page }) => {
  await page.goto("/play/IIII1111");
  await expect(
    page.getByRole("heading", { name: "Link d'invito non valido" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Torna al menu" })).toBeVisible();
});

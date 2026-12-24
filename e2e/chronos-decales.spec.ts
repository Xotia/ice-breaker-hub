import { expect, type Locator, type Page } from "@playwright/test";
import { decalerHorloge, dormir, secondes } from "./horloge";
import { openLobby, openPhone, test } from "./players";

// Des téléphones à l'heure fausse affichent le même chrono que les autres.
// Vote de Rank King : 10 s ; discussion de Spyfall et nuit de When I Dream : 8 s.
const AVANCE = 4 * 60_000;
const RETARD = -4 * 60_000;

async function verifierChronos(chronos: Locator[], total: number): Promise<void> {
  for (const chrono of chronos) await expect(chrono).toBeVisible();
  const lus = await Promise.all(chronos.map(async (c) => secondes(await c.innerText())));
  for (const lu of lus) {
    expect(lu).toBeGreaterThan(total - 5);
    expect(lu).toBeLessThanOrEqual(total);
  }
}

/** Un réveil après 3 s de sommeil retire bien 3 s. */
async function verifierReveil(page: Page, chrono: Locator): Promise<void> {
  const avant = secondes(await chrono.innerText());
  await dormir(page, 3000);
  await expect.poll(async () => secondes(await chrono.innerText())).toBeLessThanOrEqual(avant - 3);
  expect(secondes(await chrono.innerText())).toBeGreaterThanOrEqual(avant - 5);
}

test("Rank King : horloges décalées de 4 min, même chrono de vote, même après rechargement", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", ["Ana", "Ben", "Chloe", "Dan"]);
  await decalerHorloge(pages[1], AVANCE);
  await decalerHorloge(pages[2], RETARD);
  await decalerHorloge(pages[3], 0);
  const reglage = pages[0].getByRole("combobox", { name: "Chrono du vote" });
  // Sans le réglage (avant cette version), le vote a toujours un chrono.
  if (await reglage.count()) await reglage.selectOption("45");
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  let roi = -1;
  await expect
    .poll(async () => {
      const n = await Promise.all(pages.map((p) => p.getByTestId("theme").count()));
      return (roi = n.indexOf(1));
    })
    .toBeGreaterThanOrEqual(0);
  await pages[roi].getByRole("button", { name: "Valider le classement" }).click();

  const chronos = pages.map((p) => p.getByRole("timer"));
  await verifierChronos(chronos, 10);
  await pages[1].reload();
  await verifierChronos([chronos[1]], 10);
  await verifierReveil(pages[3], chronos[3]);
});

test("Spyfall : horloges décalées de 4 min, même chrono de discussion, même après rechargement", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "spyfall", ["Ana", "Ben", "Chloe"]);
  await decalerHorloge(pages[1], AVANCE);
  await decalerHorloge(pages[2], RETARD);
  await pages[0].getByRole("combobox", { name: "Chrono de discussion" }).selectOption("5");
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  await pages[0].getByRole("button", { name: "Démarrer la discussion" }).click();

  const chronos = pages.map((p) => p.getByRole("timer"));
  await verifierChronos(chronos, 8);
  await pages[2].reload();
  await verifierChronos([chronos[2]], 8);
  await verifierReveil(pages[1], chronos[1]);
});

test("When I Dream : horloges décalées de 4 min, même nuit et même délai de reconnexion", async ({
  browser,
}) => {
  const host = await openPhone(browser, "/when-i-dream/");
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const code = (await host.getByTestId("lobby-code").innerText()).trim();
  const pages = [host];
  for (const pseudo of ["Ben", "Chloe", "Dan", "Eva"]) {
    const page = await openPhone(browser, `/when-i-dream/?code=${code}`);
    await page.getByTestId("home-name-input").fill(pseudo);
    await page.getByTestId("home-join-button").click();
    await expect(page.getByTestId("lobby-code")).toHaveText(code);
    pages.push(page);
  }
  await expect(host.getByTestId("lobby-player")).toHaveCount(5);
  await decalerHorloge(pages[1], AVANCE);
  await decalerHorloge(pages[2], RETARD);
  for (const page of pages) await expect(page.getByTestId("lobby-code")).toBeVisible();
  await host.getByTestId("lobby-start-button").click();
  for (const page of pages) await page.getByTestId("role-ready-button").click();

  const restants = pages.slice(0, 4);
  const chronos = restants.map((p) => p.getByTestId("night-timer"));
  await verifierChronos(chronos, 8);
  await pages[1].reload();
  await verifierChronos([chronos[1]], 8);

  // Eva coupe : délai de grâce de 60 s, le même partout.
  await pages[4].context().close();
  const badges = restants.map((p) => p.getByTestId("player-connection-badge"));
  for (const badge of badges) await expect(badge).toBeVisible();
  for (const badge of badges) {
    const lu = Number((await badge.innerText()).match(/\((\d+)s\)/)![1]);
    expect(lu).toBeGreaterThan(50);
    expect(lu).toBeLessThanOrEqual(60);
  }
  await verifierReveil(pages[2], chronos[2]);
});

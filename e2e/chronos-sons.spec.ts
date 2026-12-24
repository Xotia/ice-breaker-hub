import { expect, type Browser, type Page } from "@playwright/test";
import { openLobby, openPhone, test } from "./players";
import { dings, espionnerSons, tics, type Son } from "./sons";

// Vote de Rank King : 10 s ; discussion de Spyfall et nuit de When I Dream : 8 s.
type Lire = () => Promise<Son[]>;

/** Installe le faux AudioContext sur un téléphone déjà dans sa salle d'attente. */
async function ecouter(page: Page): Promise<Lire> {
  const lire = await espionnerSons(page);
  await page.reload();
  return lire;
}

async function silence(sons: Lire[]): Promise<void> {
  for (const lire of sons) expect(await lire()).toEqual([]);
}

/** Plus aucune note pendant 2,5 s. */
async function plusRien(page: Page, lire: Lire): Promise<void> {
  const avant = (await lire()).length;
  await page.waitForTimeout(2500);
  expect((await lire()).length).toBe(avant);
}

async function voteRankKing(browser: Browser, chrono: string) {
  const pages = await openLobby(browser, "rank-king", ["Ana", "Ben", "Chloe", "Dan"]);
  const sons: Lire[] = [];
  for (const page of pages) sons.push(await ecouter(page));
  await pages[0].getByRole("combobox", { name: "Chrono du vote" }).selectOption(chrono);
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  let roi = -1;
  await expect
    .poll(async () => {
      const n = await Promise.all(pages.map((p) => p.getByTestId("theme").count()));
      return (roi = n.indexOf(1));
    })
    .toBeGreaterThanOrEqual(0);
  await pages[roi].getByRole("button", { name: "Valider le classement" }).click();
  await expect(pages[0].getByText("Quel était le thème ?")).toBeVisible();
  return { pages, sons, roi };
}

test("Rank King : tics et ding de fin sur le seul téléphone de l'hôte", async ({ browser }) => {
  const { pages, sons } = await voteRankKing(browser, "30");
  await expect(pages[0].getByTestId("revealed-theme")).toBeVisible({ timeout: 25_000 });
  await expect.poll(async () => dings(await sons[0]()).length).toBeGreaterThan(0);
  const notes = await sons[0]();
  expect(tics(notes).length).toBeGreaterThanOrEqual(7);
  expect(tics(notes).every((t) => t.freq === 1760)).toBe(true);
  // Une seule sonnerie (une cloche = une note d'au moins 1 s).
  expect(dings(notes)).toHaveLength(1);
  await silence(sons.slice(1));
});

test("Rank King : vote clos avant la fin, pas de ding, les tics s'arrêtent", async ({ browser }) => {
  const { pages, sons, roi } = await voteRankKing(browser, "30");
  await expect.poll(async () => tics(await sons[0]()).length).toBeGreaterThan(0);
  for (const [i, page] of pages.entries()) {
    if (i !== roi) await page.locator(".rk-option").first().click();
  }
  await expect(pages[0].getByTestId("revealed-theme")).toBeVisible();
  await plusRien(pages[0], sons[0]);
  expect(dings(await sons[0]())).toHaveLength(0);
});

test("Rank King sans chrono : aucun son", async ({ browser }) => {
  const { pages, sons } = await voteRankKing(browser, "");
  await pages[0].waitForTimeout(2500);
  await silence(sons);
});

async function discussionSpyfall(browser: Browser) {
  const pages = await openLobby(browser, "spyfall", ["Ana", "Ben", "Chloe"]);
  const sons: Lire[] = [];
  for (const page of pages) sons.push(await ecouter(page));
  await pages[0].getByRole("combobox", { name: "Chrono de discussion" }).selectOption("5");
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  await pages[0].getByRole("button", { name: "Démarrer la discussion" }).click();
  await expect(pages[0].getByRole("timer")).toBeVisible();
  return { pages, sons };
}

test("Spyfall : tics et ding de fin sur le seul téléphone de l'hôte", async ({ browser }) => {
  const { pages, sons } = await discussionSpyfall(browser);
  await expect(pages[0].getByText("Qui est l'imposteur ?")).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => dings(await sons[0]()).length).toBeGreaterThan(0);
  expect(tics(await sons[0]()).length).toBeGreaterThanOrEqual(5);
  expect(dings(await sons[0]())).toHaveLength(1);
  await silence(sons.slice(1));
});

test("Spyfall : « Passer au vote » coupe le son, sans ding", async ({ browser }) => {
  const { pages, sons } = await discussionSpyfall(browser);
  await pages[0].getByRole("button", { name: "Passer au vote" }).click();
  await pages[0].getByRole("dialog").getByRole("button", { name: "Oui, voter" }).click();
  await expect(pages[0].getByText("Qui est l'imposteur ?")).toBeVisible();
  await plusRien(pages[0], sons[0]);
  expect(dings(await sons[0]())).toHaveLength(0);
});

test("Spyfall : connexion coupée, plus aucun son", async ({ browser }) => {
  const { pages, sons } = await discussionSpyfall(browser);
  await expect.poll(async () => tics(await sons[0]()).length).toBeGreaterThan(0);
  await pages[0].context().setOffline(true);
  await expect(pages[0].getByText("Connexion à la partie…")).toBeVisible();
  await plusRien(pages[0], sons[0]);
  await pages[0].context().setOffline(false);
});

async function nuit(browser: Browser) {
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
  const sons: Lire[] = [];
  for (const page of pages) {
    sons.push(await ecouter(page));
    await expect(page.getByTestId("lobby-code")).toBeVisible();
  }
  await host.getByTestId("lobby-start-button").click();
  for (const page of pages) await expect(page.getByTestId("role-badge")).toBeVisible();
  const roles = await Promise.all(
    pages.map((p) => p.getByTestId("role-badge").getAttribute("data-role")),
  );
  const reveur = roles.indexOf("dreamer");
  for (const page of pages) await page.getByTestId("role-ready-button").click();
  for (const page of pages) await expect(page.getByTestId("night-screen")).toBeVisible();
  const arbitre = (reveur + 1) % 5;
  return { pages, sons, reveur, arbitre };
}

async function quitter(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Quitter la partie" }).click();
  await page.getByRole("button", { name: "Oui" }).click();
}

test("When I Dream : le sablier ne sonne que chez l'arbitre", async ({ browser }) => {
  const { pages, sons, arbitre } = await nuit(browser);
  await expect.poll(async () => dings(await sons[arbitre]()).length, { timeout: 20_000 }).toBeGreaterThan(0);
  expect(tics(await sons[arbitre]()).length).toBeGreaterThanOrEqual(5);
  expect(dings(await sons[arbitre]())).toHaveLength(1);
  await silence(sons.filter((_, i) => i !== arbitre));
  await plusRien(pages[arbitre], sons[arbitre]);
});

test("When I Dream : le son suit le relais d'arbitre", async ({ browser }) => {
  const { pages, sons, arbitre } = await nuit(browser);
  await quitter(pages[arbitre]);
  const relais = (arbitre + 1) % 5;
  await expect(pages[relais].getByTestId("night-mark-found-button")).toBeVisible();
  const parti = (await sons[arbitre]()).length;
  await expect.poll(async () => dings(await sons[relais]()).length, { timeout: 20_000 }).toBeGreaterThan(0);
  expect(tics(await sons[relais]()).length).toBeGreaterThan(0);
  // Celui qui a quitté n'entend plus rien.
  expect((await sons[arbitre]()).length).toBe(parti);
});

test("When I Dream : le Rêveur parti avant la fin, pas de ding", async ({ browser }) => {
  const { pages, sons, reveur, arbitre } = await nuit(browser);
  await expect.poll(async () => tics(await sons[arbitre]()).length).toBeGreaterThan(0);
  await quitter(pages[reveur]);
  await expect(pages[arbitre].getByTestId("night-screen")).toHaveCount(0);
  await plusRien(pages[arbitre], sons[arbitre]);
  expect(dings(await sons[arbitre]())).toHaveLength(0);
});

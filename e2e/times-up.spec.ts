import { expect, test, type Page } from "@playwright/test";
import { dings, espionnerSons, tics } from "./sons";

const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const lancer = (page: Page) => bouton(page, "Prêt, lancer le tour").click();

/** Accueil réglé sur 20 s, jusqu'au premier « passe le téléphone ». */
async function ouvrirPartie(page: Page): Promise<void> {
  await page.clock.install();
  await page.goto("/times-up");
  await page.getByLabel("Nom de l'équipe 1").fill("Les Chats");
  await page.getByLabel("Nom de l'équipe 2").fill("Les Chiens");
  await bouton(page, "20 s").click();
  await expect(page.getByText("Cartes par partie")).toHaveCount(0);
  await bouton(page, "Commencer la partie").click();
  await expect(page.getByRole("heading", { name: "Description libre" })).toBeVisible();
  await bouton(page, "C'est parti").click();
}

async function laisserFinir(page: Page): Promise<void> {
  await lancer(page);
  await page.clock.fastForward(21_000);
}

test("Time's Up : partie courte, 2 équipes, 3 manches jusqu'aux résultats", async ({ page }) => {
  await ouvrirPartie(page);
  await expect(
    page.getByRole("heading", { name: "Passe le téléphone à l'équipe Les Chats" }),
  ).toBeVisible();
  await expect(page.getByTestId("carte")).toHaveCount(0);

  // Tour 1 : une carte passée, deux trouvées, puis le temps s'écoule.
  await lancer(page);
  await expect(page.getByTestId("timer")).toHaveText("20 s");
  const passee = await page.getByTestId("carte").innerText();
  await bouton(page, "Passer").click();
  await expect(page.getByTestId("carte")).not.toHaveText(passee);
  await bouton(page, "Trouvé").click();
  await bouton(page, "Trouvé").click();
  await expect(page.getByText("2 cartes trouvées")).toBeVisible();
  const enMain = await page.getByTestId("carte").innerText();
  await page.clock.fastForward(21_000);

  // La carte restée en main ne revient pas à l'équipe suivante.
  await expect(
    page.getByRole("heading", { name: "Passe le téléphone à l'équipe Les Chiens" }),
  ).toBeVisible();
  await lancer(page);
  await expect(page.getByTestId("carte")).not.toHaveText(enMain);
  await page.clock.fastForward(21_000);

  // Chaque équipe a joué : le choix. Un tour de plus, puis la manche 2.
  await expect(page.getByRole("heading", { name: "Chaque équipe a joué" })).toBeVisible();
  await expect(page.getByText("2 cartes trouvées.")).toBeVisible();
  await bouton(page, "Refaire un tour").click();
  await laisserFinir(page);
  await laisserFinir(page);
  await bouton(page, "Passer à la manche 2").click();

  const regles = ["Un seul mot", "Mime"];
  const equipes = ["Les Chats", "Les Chiens"];
  for (let manche = 2; manche <= 3; manche++) {
    await expect(page.getByRole("heading", { name: regles[manche - 2] })).toBeVisible();
    await expect(page.getByText(`Manche ${manche} sur 3`)).toBeVisible();
    await bouton(page, "C'est parti").click();
    await expect(page.getByText("2 cartes restantes")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: `Passe le téléphone à l'équipe ${equipes[manche - 2]}` }),
    ).toBeVisible();
    await lancer(page);
    await bouton(page, "Trouvé").click();
    await expect(page.getByText("1 carte restante")).toBeVisible();
    await bouton(page, "Trouvé").click();
    await expect(page.getByRole("heading", { name: `Manche ${manche} terminée` })).toBeVisible();
    await bouton(page, manche < 3 ? "Manche suivante" : "Voir les résultats").click();
  }

  await expect(page.getByRole("heading", { name: "Résultats" })).toBeVisible();
  // 2 cartes x 3 manches.
  await expect(page.locator(".tu-scores li")).toHaveText([
    "Les Chats : 4 pts (2 + 2 + 0)",
    "Les Chiens : 2 pts (0 + 0 + 2)",
  ]);

  await bouton(page, "Rejouer").click();
  await expect(page.getByRole("heading", { name: /Time's Up/ })).toBeVisible();
  await bouton(page, "← Retour aux jeux").click();
  await expect(page.getByRole("heading", { name: /Ice-Breaker/ })).toBeVisible();
});

test("Time's Up : aucune carte trouvée, on ne peut que refaire un tour", async ({ page }) => {
  await ouvrirPartie(page);
  await laisserFinir(page);
  await laisserFinir(page);
  await expect(page.getByText("0 carte trouvée.")).toBeVisible();
  await expect(page.getByText(/il en faut au moins une/)).toBeVisible();
  await expect(bouton(page, "Passer à la manche 2")).toHaveCount(0);
  await bouton(page, "Refaire un tour").click();
  await expect(
    page.getByRole("heading", { name: "Passe le téléphone à l'équipe Les Chats" }),
  ).toBeVisible();
});

test("Time's Up : tics, un seul ding au temps écoulé, aucun si la pile est vidée", async ({
  page,
}) => {
  const lireSons = await espionnerSons(page);
  await ouvrirPartie(page);
  expect(await lireSons()).toHaveLength(0);
  await lancer(page);
  await expect(page.getByTestId("timer")).toHaveText("20 s");
  expect(tics(await lireSons())).toHaveLength(1);
  const normal = tics(await lireSons())[0];
  for (let k = 1; k <= 10; k++) await page.clock.runFor(1_000);
  await expect(page.getByTestId("timer")).toHaveText("10 s");
  expect(tics(await lireSons())).toHaveLength(11);
  expect(tics(await lireSons()).at(-1)!.freq).toBeGreaterThan(normal.freq);
  await bouton(page, "Trouvé").click();
  expect(dings(await lireSons())).toHaveLength(0);
  await page.clock.fastForward(60_000);
  await page.clock.runFor(2_000);
  expect(dings(await lireSons())).toHaveLength(1);

  await laisserFinir(page);
  await bouton(page, "Passer à la manche 2").click();
  await bouton(page, "C'est parti").click();
  const avant = dings(await lireSons()).length;
  await lancer(page);
  await bouton(page, "Trouvé").click();
  await expect(page.getByRole("heading", { name: "Manche 2 terminée" })).toBeVisible();
  await page.clock.runFor(3_000);
  expect(dings(await lireSons())).toHaveLength(avant);
});

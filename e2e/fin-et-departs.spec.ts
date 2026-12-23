import { expect, type Page } from "@playwright/test";
import { cutNetwork, openLobby, test } from "./players";

const PASSER = { name: "Passer au vote" };
const MANCHE_SUIVANTE = { name: /manche suivante/i };
const FIN = { name: "Fin de la partie", exact: true } as const;
const QUITTER = { name: "Quitter la partie", exact: true } as const;
const AVIS_HOTE = "Vous êtes maintenant l'hôte de la partie.";
const MAX_ESSAIS = 8;

async function confirmerFin(page: Page): Promise<void> {
  await page.getByRole("button", FIN).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Oui, terminer" })
    .click();
}

async function confirmerDepart(page: Page): Promise<void> {
  await page.getByRole("button", QUITTER).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Oui", exact: true })
    .click();
}

async function verifierAccueil(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/undercover$/);
  await expect(
    page.getByRole("button", { name: "Créer une partie" }),
  ).toBeVisible();
}

async function verifierClassementFinal(
  page: Page,
  pseudos: string[],
): Promise<void> {
  await expect(
    page.getByRole("heading", { name: "Fin de la partie" }),
  ).toBeVisible();
  await expect(page.locator(".scoreboard-row")).toHaveCount(pseudos.length);
  for (const pseudo of pseudos) {
    await expect(
      page.locator(".scoreboard-row", { hasText: pseudo }),
    ).toHaveCount(1);
  }
}

/**
 * Mène la manche jusqu'aux résultats : à chaque tour, tous les vivants votent
 * contre `cible` (la cible vote pour un autre vivant : majorité stricte), le
 * dernier joueur vivant hors hôte (`hoteIndex`). Le résultat ne dépend pas des rôles : un
 * éliminé met fin à la manche (parité ou victoire civile) ou la prolonge d'un tour.
 */
async function jouerJusquAuxResultats(
  pages: Page[],
  pseudos: string[],
  presents: number[],
  hoteIndex = 0,
): Promise<void> {
  const host = pages[hoteIndex];
  let vivants = [...presents];
  for (let tour = 1; tour <= 4; tour++) {
    await host.getByRole("button", PASSER).click();
    const cible = [...vivants].reverse().find((i) => i !== hoteIndex)!;
    for (const i of vivants) {
      const pour = i === cible ? vivants.find((j) => j !== cible)! : cible;
      await pages[i]
        .locator(".vote-option", { hasText: pseudos[pour] })
        .click();
    }
    vivants = vivants.filter((i) => i !== cible);

    const resultats = host.getByRole("button", MANCHE_SUIVANTE);
    const passer = host.getByRole("button", PASSER);
    await expect
      .poll(async () => (await resultats.count()) + (await passer.count()), {
        timeout: 15_000,
      })
      .toBeGreaterThan(0);
    if ((await resultats.count()) > 0) return;
  }
  throw new Error("la manche n'a pas abouti aux résultats en 4 tours");
}

test("partie complète : manche jusqu'aux résultats, fin de la partie, classement, retour à l'accueil", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "undercover", pseudos);
  const [host] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  for (const page of pages)
    await expect(page.getByText(/Tour 1/)).toBeVisible();

  await jouerJusquAuxResultats(pages, pseudos, [0, 1, 2]);
  await expect(host.getByRole("button", MANCHE_SUIVANTE)).toBeVisible();

  await confirmerFin(host);
  for (const page of pages) {
    await verifierClassementFinal(page, pseudos);
  }
  // Une manche terminée a rapporté au moins un point.
  await expect(host.getByText("1 pt").first()).toBeVisible();

  for (const page of pages) {
    await page.getByRole("button", { name: "Retour à l'accueil" }).click();
    await verifierAccueil(page);
  }
});

test("« Fin de la partie » en pleine manche : confirmation, classement pour tous, rechargement", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "undercover", pseudos);
  const [host, guest] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  for (const page of pages)
    await expect(page.getByText(/Tour 1/)).toBeVisible();

  // Seul l'hôte a le bouton ; Échap annule.
  await expect(guest.getByRole("button", FIN)).toHaveCount(0);
  await host.getByRole("button", FIN).click();
  await expect(host.getByRole("dialog")).toBeVisible();
  await host.keyboard.press("Escape");
  await expect(host.getByRole("dialog")).toHaveCount(0);
  await expect(host.getByText(/Tour 1/)).toBeVisible();

  await confirmerFin(host);
  for (const page of pages) {
    await verifierClassementFinal(page, pseudos);
    await expect(page.getByRole("button", PASSER)).toHaveCount(0);
  }
  // Manche annulée : aucun point.
  await expect(host.getByText(/[1-9] pts?/)).toHaveCount(0);

  // Un joueur qui revient sur la partie terminée retrouve le classement.
  await guest.reload();
  await verifierClassementFinal(guest, pseudos);

  await host.getByRole("button", { name: "Retour à l'accueil" }).click();
  await verifierAccueil(host);
});

test("l'hôte quitte en pleine partie : le joueur suivant devient hôte et la partie continue", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  let verifie = false;
  for (let essai = 1; essai <= MAX_ESSAIS && !verifie; essai++) {
    const pages = await openLobby(browser, "undercover", pseudos);
    const [ana, ben, chloe, dan] = pages;
    await ana.getByRole("button", { name: "Lancer la partie" }).click();
    for (const page of pages)
      await expect(page.getByText(/Tour 1/)).toBeVisible();

    await confirmerDepart(ana);
    await verifierAccueil(ana);

    // Si l'hôte était l'unique infiltré, les civils gagnent aussitôt : rôle
    // aléatoire, on recommence avec une nouvelle partie.
    const passer = ben.getByRole("button", PASSER);
    const resultats = ben.getByRole("button", MANCHE_SUIVANTE);
    await expect
      .poll(async () => (await passer.count()) + (await resultats.count()), {
        timeout: 15_000,
      })
      .toBeGreaterThan(0);
    await expect(ben.getByText(AVIS_HOTE)).toBeVisible();
    if ((await passer.count()) === 0) continue;

    verifie = true;
    await expect(chloe.getByText(AVIS_HOTE)).toHaveCount(0);
    await expect(chloe.getByRole("button", PASSER)).toHaveCount(0);
    // L'hôte parti n'est plus dans l'ordre de parole.
    await expect(ben.locator(".description-panel")).not.toContainText("Ana");

    await jouerJusquAuxResultats(pages, pseudos, [1, 2, 3], 1);
    await expect(ben.getByRole("button", MANCHE_SUIVANTE)).toBeVisible();
  }
  expect(
    verifie,
    `l'hôte a toujours été l'unique infiltré en ${MAX_ESSAIS} essais`,
  ).toBe(true);
});

test("l'hôte coupé 20 s reste hôte", async ({ browser }) => {
  const pages = await openLobby(browser, "undercover", ["Ana", "Ben", "Chloe"]);
  const [ana, ben] = pages;

  await cutNetwork(ana, 20_000);
  await expect(ana.getByText("Connexion à la partie…")).toBeHidden();

  await expect(
    ana.getByRole("button", { name: "Lancer la partie" }),
  ).toBeVisible();
  await expect(
    ben.getByRole("button", { name: "Lancer la partie" }),
  ).toHaveCount(0);
  await expect(ben.getByText(AVIS_HOTE)).toHaveCount(0);
  await expect(ana.getByText(AVIS_HOTE)).toHaveCount(0);
});

test("un joueur qui quitte n'est plus dans la manche suivante", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "undercover", pseudos);
  const [ana, ben, chloe, dan] = pages;
  await ana.getByRole("button", { name: "Lancer la partie" }).click();
  for (const page of pages)
    await expect(page.getByText(/Tour 1/)).toBeVisible();
  await jouerJusquAuxResultats(pages, pseudos, [0, 1, 2, 3]);

  // Dan part pendant les résultats : la manche terminée n'est pas touchée.
  await confirmerDepart(dan);
  await verifierAccueil(dan);

  await ana.getByRole("button", MANCHE_SUIVANTE).click();
  for (const page of [ana, ben, chloe]) {
    await expect(page.getByText(/Tour 1/)).toBeVisible();
    await expect(page.locator(".description-panel .player-item")).toHaveCount(
      3,
    );
    await expect(page.locator(".description-panel")).not.toContainText("Dan");
  }

  await ana.getByRole("button", PASSER).click();
  await expect(ana.locator(".vote-option")).toHaveCount(2);
  await expect(ana.locator(".vote-option", { hasText: "Dan" })).toHaveCount(0);
  await expect(ben.locator(".vote-option", { hasText: "Dan" })).toHaveCount(0);
});

test("à 3 joueurs, un départ met fin à la partie : classement chez les 2 restants", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "undercover", pseudos);
  const [ana, ben, chloe] = pages;
  await ana.getByRole("button", { name: "Lancer la partie" }).click();
  for (const page of pages)
    await expect(page.getByText(/Tour 1/)).toBeVisible();

  await confirmerDepart(chloe);
  await verifierAccueil(chloe);

  await verifierClassementFinal(ana, ["Ana", "Ben"]);
  await verifierClassementFinal(ben, ["Ana", "Ben"]);
  await expect(ana.getByRole("button", PASSER)).toHaveCount(0);
});

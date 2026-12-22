import { expect, type Page } from "@playwright/test";
import { openLobby, test, verifierRangs } from "./players";

const PASSER = { name: "Passer au vote" };
const MAX_ESSAIS = 6;

test("Undercover : indices à voix haute, aucune saisie, « Passer au vote » pour l'hôte seul", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "undercover", ["Ana", "Ben", "Chloe"]);
  const [host, ...others] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();

  for (const page of pages) {
    await expect(page.getByText(/Tour 1/)).toBeVisible();
    await expect(page.getByText(/à voix haute/)).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
  }
  await expect(host.getByRole("button", PASSER)).toBeVisible();
  for (const page of others) {
    await expect(page.getByRole("button", PASSER)).toHaveCount(0);
  }
});

/**
 * Mène un tour : l'hôte passe au vote, puis chaque joueur vivant vote pour
 * `target` (la cible vote pour un autre vivant). Mr. White est désactivé par
 * défaut : pas de devinette qui bloquerait la manche.
 */
async function playTurn(
  pages: Page[],
  pseudos: string[],
  alive: number[],
  target: number,
): Promise<void> {
  await pages[0].getByRole("button", PASSER).click();
  // Lisible sur fond sombre : un bouton n'hérite pas de la couleur du texte.
  await expect(pages[alive[0]].locator(".vote-option").first()).not.toHaveCSS(
    "color",
    "rgb(0, 0, 0)",
  );
  for (const i of alive) {
    const voteFor = i === target ? alive.find((j) => j !== target)! : target;
    await pages[i]
      .locator(".vote-option", { hasText: pseudos[voteFor] })
      .click();
  }
}

/** La croix du résultat du vote se touche du doigt et ferme le message. */
async function fermerBanniere(page: Page): Promise<void> {
  const banniere = page.locator(".vote-resolved-banner");
  const croix = banniere.getByRole("button", { name: "Fermer" });
  await expect(croix).toBeVisible();
  const boite = (await croix.boundingBox())!;
  expect(boite.width).toBeGreaterThanOrEqual(44);
  expect(boite.height).toBeGreaterThanOrEqual(44);
  await croix.click();
  // Délai court : la bannière s'efface aussi toute seule au bout de 6 s.
  await expect(banniere).toHaveCount(0, { timeout: 1_000 });
}

type Suite = "manche-finie" | "tour-suivant";

/** Attend la fin du vote : résultats de manche, ou nouveau tour (« Passer au vote » chez l'hôte). */
async function attendreSuite(host: Page): Promise<Suite> {
  const resultats = host.getByRole("button", { name: /manche suivante/i });
  const passer = host.getByRole("button", PASSER);
  await expect
    .poll(async () => (await resultats.count()) + (await passer.count()), {
      timeout: 15_000,
    })
    .toBeGreaterThan(0);
  return (await resultats.count()) > 0 ? "manche-finie" : "tour-suivant";
}

test("Undercover : l'hôte éliminé garde « Passer au vote » et la manche va jusqu'aux résultats", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan", "Eva"];
  const pages = await openLobby(browser, "undercover", pseudos);
  const host = pages[0];

  let hoteEliminePuisSuite = false;
  for (let essai = 1; essai <= MAX_ESSAIS && !hoteEliminePuisSuite; essai++) {
    // Les essais suivants partent de « Manche suivante », cliqué en fin de boucle.
    if (essai === 1) {
      await host.getByRole("button", { name: "Lancer la partie" }).click();
    }
    await expect(host.getByRole("heading", { name: `Manche ${essai}` })).toBeVisible();
    await expect(host.getByText(/Tour 1/)).toBeVisible();

    // Tour 1 : les 5 joueurs votent contre l'hôte.
    let alive = [0, 1, 2, 3, 4];
    await playTurn(pages, pseudos, alive, 0);
    alive = alive.filter((i) => i !== 0);

    if (essai === 1) {
      await fermerBanniere(pages[1]);
    }

    let suite = await attendreSuite(host);
    if (suite === "tour-suivant") {
      hoteEliminePuisSuite = true;
      // L'hôte éliminé garde la main sur la manche.
      await expect(host.getByText(/Vous êtes éliminé/)).toBeVisible();
      await expect(host.getByRole("button", PASSER)).toBeVisible();
    }

    // Tour après tour : tous les vivants votent pour le premier vivant (hors
    // hôte), jusqu'à la fin de la manche.
    for (let garde = 0; suite === "tour-suivant" && garde < 6; garde++) {
      const cible = alive[0];
      await playTurn(pages, pseudos, alive, cible);
      alive = alive.filter((i) => i !== cible);
      suite = await attendreSuite(host);
    }

    // Première manche : les civils marquent ensemble ou ne marquent pas.
    if (essai === 1 && suite === "manche-finie") {
      await verifierRangs(host);
    }

    // Résultats affichés dans tous les cas (y compris si l'élimination de
    // l'hôte a terminé la manche : rôle aléatoire).
    expect(suite).toBe("manche-finie");
    await expect(host.getByText(/manche suivante/i).first()).toBeVisible();

    if (!hoteEliminePuisSuite && essai < MAX_ESSAIS) {
      await host.getByRole("button", { name: /manche suivante/i }).click();
    }
  }
  expect(
    hoteEliminePuisSuite,
    `aucune manche n'a continué après l'élimination de l'hôte en ${MAX_ESSAIS} essais`,
  ).toBe(true);
});

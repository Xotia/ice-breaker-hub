import { expect, type Page } from "@playwright/test";
import { openLobby, test, verifierRangs } from "./players";

// La discussion dure SPYFALL_DISCUSSION_MS (8 s pour la suite, voir
// playwright.config.ts), puis le vote s'ouvre seul.
const FIN = { name: "Fin de la partie", exact: true } as const;
const QUITTER = { name: "Quitter la partie", exact: true } as const;
const AVIS_HOTE = "Vous êtes maintenant l'hôte de la partie.";
const DEMARRER = { name: "Démarrer la discussion" };
const MANCHE_SUIVANTE = { name: "Manche suivante" };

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
    .getByRole("button", { name: "Oui, quitter" })
    .click();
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
 * Mène une manche lancée jusqu'aux résultats : discussion, vote de tous contre
 * `cible` (la cible vote pour un autre), puis devinette de l'imposteur, quel
 * qu'il soit.
 */
async function jouerManche(
  pages: Page[],
  pseudos: string[],
  hote: Page,
): Promise<void> {
  await hote.getByRole("button", DEMARRER).click();
  for (const page of pages) {
    await expect(page.getByText("Qui est l'imposteur ?")).toBeVisible({
      timeout: 30_000,
    });
  }
  // Lisible sur fond sombre : un bouton n'hérite pas de la couleur du texte.
  await expect(pages[0].locator(".vote-option").first()).not.toHaveCSS(
    "color",
    "rgb(0, 0, 0)",
  );
  const cible = pseudos[pseudos.length - 1];
  for (const [i, page] of pages.entries()) {
    const pour = pseudos[i] === cible ? pseudos[0] : cible;
    await page.locator(".vote-option", { hasText: pour }).click();
  }

  // Vote résolu : seul l'imposteur voit la grille des lieux.
  const devinette = pages.map((p) =>
    p.getByRole("heading", { name: "Devinez le lieu mystère" }),
  );
  await expect
    .poll(async () => {
      const visibles = await Promise.all(devinette.map((d) => d.count()));
      return visibles.reduce((a, b) => a + b, 0);
    })
    .toBe(1);
  const imposteur = pages[
    (await Promise.all(devinette.map((d) => d.count()))).indexOf(1)
  ];
  // Lieux assez grands pour un doigt.
  const lieu = imposteur.locator(".bonus-option").first();
  expect((await lieu.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await lieu.click();

  for (const page of pages) {
    await expect(page.getByText(/^Fin de la manche \d+$/)).toBeVisible();
    await expect(page.locator(".scoreboard-row")).toHaveCount(pages.length);
  }
}

test("Spyfall : partie complète, puis « Fin de la partie » mène tout le monde au classement", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host] = pages;

  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await jouerManche(pages, pseudos, host);
  // À trois, deux joueurs sont toujours à égalité après une manche.
  await verifierRangs(host);

  // Le non-hôte n'a pas « Fin de la partie ».
  await expect(pages[1].getByRole("button", FIN)).toHaveCount(0);
  await confirmerFin(host);
  for (const page of pages) {
    await verifierClassementFinal(page, pseudos);
  }

  // Un rechargement retrouve le classement final.
  await pages[2].reload();
  await verifierClassementFinal(pages[2], pseudos);

  await host.getByRole("button", { name: "Retour à l'accueil" }).click();
  await expect(host).toHaveURL(/\/spyfall$/);
  await expect(
    host.getByRole("button", { name: "Créer une partie" }),
  ).toBeVisible();
});

test("Spyfall : l'hôte quitte en pleine manche, le suivant prend la main et la partie continue", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [ana, ben, chloe, dan] = pages;

  await ana.getByRole("button", { name: "Lancer la partie" }).click();
  await expect(chloe.getByRole("heading", { name: "Manche 1" })).toBeVisible();

  await confirmerDepart(ana);
  await expect(ana).toHaveURL(/\/spyfall$/);

  // Ben, arrivé en deuxième, devient hôte et en est averti ; pas les autres.
  await expect(ben.getByText(AVIS_HOTE)).toBeVisible();
  await expect(chloe.getByText(AVIS_HOTE)).toHaveCount(0);
  await expect(ben.getByRole("button", FIN)).toBeVisible();

  // Si Ana était l'imposteur, la manche est annulée sans points ; sinon elle
  // continue. Dans les deux cas, Ben fait avancer la partie.
  const restants = [ben, chloe, dan];
  const demarrer = ben.getByRole("button", DEMARRER);
  const suivante = ben.getByRole("button", MANCHE_SUIVANTE);
  await expect
    .poll(async () => (await demarrer.count()) + (await suivante.count()))
    .toBeGreaterThan(0);
  if ((await suivante.count()) > 0) {
    await expect(
      chloe.getByText("L'imposteur a quitté la partie : manche annulée, sans points."),
    ).toBeVisible();
    await suivante.click();
    await expect(chloe.getByRole("heading", { name: "Manche 2" })).toBeVisible();
  }
  await jouerManche(restants, ["Ben", "Chloe", "Dan"], ben);

  // Ana n'est plus dans la partie : la manche suivante se joue à trois.
  await ben.getByRole("button", MANCHE_SUIVANTE).click();
  await ben.getByRole("button", DEMARRER).click();
  await expect(dan.getByText("Joueurs (3)")).toBeVisible();
  await expect(dan.locator(".player-item", { hasText: "Ana" })).toHaveCount(0);

  // « Fin de la partie » en pleine manche : classement pour tous les restants.
  await confirmerFin(ben);
  for (const page of restants) {
    await expect(
      page.getByRole("heading", { name: "Fin de la partie" }),
    ).toBeVisible();
  }
});

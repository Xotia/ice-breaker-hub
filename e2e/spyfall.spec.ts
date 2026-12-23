import { expect, type Page } from "@playwright/test";
import { openLobby, openPhone, test, trouverImposteur, verifierRangs } from "./players";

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

const DEVINETTE = "Devinez le lieu mystère";

async function ouvrirVote(pages: Page[], hote: Page): Promise<void> {
  await hote.getByRole("button", DEMARRER).click();
  for (const page of pages) {
    await expect(page.getByText("Qui est l'imposteur ?")).toBeVisible({
      timeout: 30_000,
    });
  }
}

async function voter(page: Page, pour: string): Promise<void> {
  await page.locator(".vote-option", { hasText: pour }).click();
}

async function verifierResultats(pages: Page[], designe: string): Promise<void> {
  for (const page of pages) {
    await expect(page.getByText(/^Fin de la manche \d+$/)).toBeVisible();
    await expect(page.locator(".round-reveal")).toContainText(designe);
    await expect(page.locator(".scoreboard-row")).toHaveCount(pages.length);
    await expect(page.getByRole("heading", { name: DEVINETTE })).toHaveCount(0);
  }
}

/**
 * Mène une manche lancée jusqu'aux résultats : discussion, vote de tous contre
 * l'imposteur ou contre un innocent (`demasque`), la cible votant pour un autre.
 * La devinette n'a lieu que si l'imposteur est démasqué.
 */
async function jouerManche(
  pages: Page[],
  pseudos: string[],
  hote: Page,
  demasque: boolean,
): Promise<void> {
  const imposteur = await trouverImposteur(pages);
  const cible = demasque ? imposteur : (imposteur + 1) % pages.length;
  await ouvrirVote(pages, hote);
  // Lisible sur fond sombre : un bouton n'hérite pas de la couleur du texte.
  await expect(pages[0].locator(".vote-option").first()).not.toHaveCSS(
    "color",
    "rgb(0, 0, 0)",
  );
  for (const [i, page] of pages.entries()) {
    await voter(page, pseudos[i === cible ? (cible + 1) % pages.length : cible]);
  }

  if (demasque) {
    // Seul l'imposteur voit la grille des lieux ; les autres l'attendent.
    for (const [i, page] of pages.entries()) {
      await expect(page.getByText("C'était bien l'imposteur !")).toBeVisible();
      await expect(page.getByRole("heading", { name: DEVINETTE })).toHaveCount(i === imposteur ? 1 : 0);
    }
    // Lieux assez grands pour un doigt.
    const lieu = pages[imposteur].locator(".bonus-option").first();
    expect((await lieu.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await lieu.click();
  }

  await verifierResultats(pages, `${pseudos[cible]} a été désigné.`);
  for (const page of pages) {
    const tentative = page.getByText("Tentative bonus de l'imposteur");
    await expect(tentative).toHaveCount(demasque ? 1 : 0);
    await expect(page.getByText("Aucune tentative")).toHaveCount(0);
  }
}

test("Spyfall : partie complète, puis « Fin de la partie » mène tout le monde au classement", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host] = pages;

  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await jouerManche(pages, pseudos, host, true);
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
  await jouerManche(restants, ["Ben", "Chloe", "Dan"], ben, true);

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

test("Spyfall : imposteur non démasqué, aucune devinette et résultats pour tous", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await jouerManche(pages, pseudos, host, false);
  // Un rechargement retrouve les résultats, vote compris.
  await pages[1].reload();
  await verifierResultats([pages[1]].concat(pages[0], pages[2]), "a été désigné.");

  // Vote clos par l'hôte sans aucune voix.
  await host.getByRole("button", MANCHE_SUIVANTE).click();
  await ouvrirVote(pages, host);
  await host.getByRole("button", { name: "Clore le vote maintenant" }).click();
  await verifierResultats(pages, "personne n'a été désigné.");
});

test("Spyfall : le départ du dernier votant termine le vote et révèle la manche", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  const imposteur = await trouverImposteur(pages);
  // Ni l'hôte ni l'imposteur : un innocent s'en va sans avoir voté.
  const partant = imposteur === 3 ? 2 : 3;
  const restants = pages.filter((_, i) => i !== partant);
  const cible = [1, 2, 3].find((i) => i !== imposteur && i !== partant)!;
  await ouvrirVote(pages, host);
  for (const [i, page] of pages.entries()) {
    if (i !== partant) await voter(page, pseudos[i === cible ? 0 : cible]);
  }
  await confirmerDepart(pages[partant]);
  await verifierResultats(restants, `${pseudos[cible]} a été désigné.`);
});

for (const ecran of [
  { viewport: { width: 375, height: 812 } },
  { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false },
]) {
  const { width, height } = ecran.viewport;
  test(`Fenêtre de confirmation centrée en ${width}x${height}`, async ({ browser }) => {
    const page = await openPhone(browser, "/spyfall", ecran);
    await page.getByLabel("Votre pseudo").fill("Ana");
    await page.getByRole("button", { name: "Créer une partie" }).click();
    await page.getByRole("button", FIN).click();
    const boite = (await page.getByRole("dialog").boundingBox())!;
    expect(Math.abs(boite.x + boite.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(boite.y + boite.height / 2 - height / 2)).toBeLessThanOrEqual(1);
  });
}

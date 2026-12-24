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

/** Vrai si l'écran du téléphone déborde en largeur. */
function deborde(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

/** Même carte pour les trois rôles, le mot en plus gros, sans débordement à 320 px. */
async function verifierCartes(pages: Page[]): Promise<void> {
  const aspects = await Promise.all(
    pages.map((page) =>
      page.locator(".uc-role-compact").evaluate((carte) => {
        const role = getComputedStyle(carte.querySelector(".uc-role-name")!);
        const mot = getComputedStyle(carte.querySelector(".sf-main")!);
        return {
          hauteur: carte.getBoundingClientRect().height,
          role: `${role.color} ${role.fontSize}`,
          mot: `${mot.color} ${mot.fontSize}`,
          bordure: getComputedStyle(carte).borderTopColor,
          tailleMot: parseFloat(mot.fontSize),
          plusGrandAilleurs: Math.max(
            ...[...document.querySelectorAll("main *:not(.sf-main)")].map((el) =>
              parseFloat(getComputedStyle(el).fontSize),
            ),
          ),
        };
      }),
    ),
  );
  expect(aspects[0].tailleMot).toBeGreaterThanOrEqual(28);
  for (const aspect of aspects) {
    expect(aspect).toEqual(aspects[0]);
    // Le titre de la page, seul, peut rivaliser.
    expect(aspect.tailleMot).toBeGreaterThanOrEqual(aspect.plusGrandAilleurs - 2);
  }

  // Les mots les plus longs du paquet, sur le plus petit écran.
  const [page] = pages;
  await page.setViewportSize({ width: 320, height: 640 });
  const carte = page.locator(".uc-role-compact");
  const origine = await carte.locator(".sf-main").textContent();
  const hauteur = (await carte.boundingBox())!.height;
  for (const mot of ["Boîte de nuit", "Bibliothèque", "Hélicoptère", "Imperméable", "Anniversaire"]) {
    const tient = await carte.locator(".sf-main").evaluate((el, texte) => {
      el.textContent = texte;
      return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight;
    }, mot);
    expect(tient, mot).toBe(true);
    expect((await carte.boundingBox())!.height).toBe(hauteur);
  }
  expect(await deborde(page)).toBe(false);
  await carte.locator(".sf-main").evaluate((el, texte) => (el.textContent = texte), origine!);
  await page.setViewportSize({ width: 375, height: 812 });
}

test("Undercover à 5 : Mr. White se trompe, la manche continue et tous voient sa proposition", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan", "Eva"];
  const pages = await openLobby(browser, "undercover", pseudos);
  const host = pages[0];
  // Case pilotée par le serveur : elle ne change qu'à sa réponse.
  await host.getByLabel("Inclure Mr. White").click();
  await expect(host.getByLabel("Inclure Mr. White")).toBeChecked();
  await host.getByRole("button", { name: "Lancer la partie" }).click();

  const cartes = () =>
    Promise.all(pages.map((page) => page.locator(".uc-role-compact").textContent()));
  for (const page of pages) {
    await expect(page.locator(".uc-role-compact")).toBeVisible();
  }
  const roles = await cartes();
  const white = roles.findIndex((carte) => carte!.includes("Mr. White"));
  const under = roles.findIndex((carte) => carte!.includes("Undercover"));
  const civils = [0, 1, 2, 3, 4].filter((i) => i !== white && i !== under);

  await verifierCartes(pages);
  await pages[1].setViewportSize({ width: 320, height: 640 });

  // Première élimination : Mr. White, qui propose un mot faux de 100 caractères.
  let alive = [0, 1, 2, 3, 4];
  await playTurn(pages, pseudos, alive, white);
  alive = alive.filter((i) => i !== white);
  const proposition = "z".repeat(100);
  await pages[white].getByRole("textbox").fill(proposition);
  await pages[white].getByRole("button", { name: "Deviner" }).click();

  const annonce = `Mr. White a proposé « ${proposition} » : mauvaise réponse.`;
  for (const [i, page] of pages.entries()) {
    await expect(page.getByText(/Tour 2/)).toBeVisible();
    // Bandeau d'élimination encore là : il ne cache pas l'annonce.
    await expect(page.locator(".vote-resolved-banner")).toBeVisible();
    await expect(page.getByText(annonce)).toBeInViewport();
    await expect(page.getByText(/Mot des civils/)).toHaveCount(0);
    expect(await page.locator(".uc-role-compact").textContent()).toBe(roles[i]);
  }
  expect(await deborde(pages[1])).toBe(false);
  await pages[1].reload();
  await expect(pages[1].getByText(annonce)).toBeVisible();

  // Deuxième élimination : un civil. Il en reste deux, la manche continue.
  await playTurn(pages, pseudos, alive, civils[0]);
  alive = alive.filter((i) => i !== civils[0]);
  for (const [i, page] of pages.entries()) {
    await expect(page.getByText(/Tour 3/)).toBeVisible();
    await expect(page.getByText(annonce)).toBeVisible();
    expect(await page.locator(".uc-role-compact").textContent()).toBe(roles[i]);
  }

  // L'Undercover éliminé : les civils gagnent, l'annonce est dans les résultats.
  await playTurn(pages, pseudos, alive, under);
  for (const page of pages) {
    await expect(page.getByText("Les Civils gagnent !")).toBeVisible();
    await expect(page.getByText(annonce)).toHaveCount(1);
  }
  expect(await deborde(pages[1])).toBe(false);
  await pages[1].reload();
  await expect(pages[1].getByText(annonce)).toBeVisible();

  // À 3, Undercover + Mr. White ne laissent qu'un civil : l'hôte corrige.
  for (const page of pages.slice(3)) {
    await page.getByRole("button", { name: "Quitter la partie" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Oui", exact: true }).click();
  }
  const suivante = host.getByRole("button", { name: /manche suivante/i });
  await expect(suivante).toBeDisabled();
  await host.getByLabel("Inclure Mr. White").click();
  await suivante.click();
  for (const page of pages.slice(0, 3)) {
    await expect(page.getByRole("heading", { name: "Manche 2" })).toBeVisible();
    await expect(page.getByText(/Tour 1/)).toBeVisible();
    await expect(page.getByText(/Mr\. White a proposé/)).toHaveCount(0);
  }
});

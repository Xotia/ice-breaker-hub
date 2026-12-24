import { expect, type Page } from "@playwright/test";
import { openLobby, test } from "./players";

const PSEUDOS = ["Ana", "Ben", "Chloe", "Dan"];
const FIN = { name: "Fin de la partie", exact: true } as const;
const QUITTER = { name: "Quitter la partie", exact: true } as const;
const SUIVANTE = { name: "Manche suivante", exact: true } as const;
const FINAL = { name: "Classement final", exact: true } as const;

/** Les réponses du serveur reçues par une page, pour vérifier ce qui circule vraiment. */
function ecouterReseau(page: Page): string[] {
  const corps: string[] = [];
  page.on("response", async (reponse) => {
    if (reponse.url().includes("/socket.io/")) {
      corps.push(await reponse.text().catch(() => ""));
    }
  });
  return corps;
}

/** Le Roi est le seul joueur dont l'écran affiche le thème secret. */
async function trouverRoi(pages: Page[]): Promise<number> {
  let roi = -1;
  await expect
    .poll(
      async () => {
        const rois: number[] = [];
        for (const [i, page] of pages.entries()) {
          if ((await page.getByTestId("theme").count()) > 0) rois.push(i);
        }
        roi = rois.length === 1 ? rois[0] : -1;
        return roi;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(0);
  return roi;
}

async function themeDuRoi(page: Page): Promise<string> {
  return (await page.getByTestId("theme").innerText()).trim();
}

async function confirmerDepart(page: Page): Promise<void> {
  await page.getByRole("button", QUITTER).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Oui", exact: true })
    .click();
}

test("Rank King : 4 joueurs, du lobby au classement final, thème secret jusqu'à la révélation", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", PSEUDOS);
  const reseaux = pages.map(ecouterReseau);
  const [host] = pages;

  // L'hôte seul règle le nombre de manches : 2 pour une partie courte.
  await expect(pages[1].getByRole("combobox")).toHaveCount(0);
  await host.getByRole("combobox", { name: "Nombre de manches" }).selectOption("2");
  await expect(pages[1].getByText("2 manches")).toBeVisible();
  await host.getByRole("button", { name: "Lancer la partie" }).click();

  const rois: number[] = [];
  const themes: string[] = [];
  const cumul = Object.fromEntries(PSEUDOS.map((p) => [p, 0]));
  for (let manche = 1; manche <= 2; manche++) {
    for (const page of pages) {
      await expect(
        page.getByRole("heading", { name: `Manche ${manche}/2` }),
      ).toBeVisible();
    }
    const roi = await trouverRoi(pages);
    const theme = await themeDuRoi(pages[roi]);
    rois.push(roi);
    themes.push(theme);

    // Avant le classement du Roi, aucun autre joueur ne reçoit le thème, ni
    // dans la page ni dans les messages du serveur.
    const autres = pages.map((_, i) => i).filter((i) => i !== roi);
    for (const i of autres) {
      await expect(
        pages[i].getByText("reçoit un thème secret"),
      ).toBeVisible();
      await expect
        .poll(() => reseaux[i].some((corps) => corps.includes("round-started")))
        .toBe(true);
      expect(reseaux[i].some((corps) => corps.includes(theme))).toBe(false);
      await expect(pages[i].locator("body")).not.toContainText(theme);
    }

    // Le Roi déplace un joueur, puis valide : tous voient son classement.
    const pseudosClasses = autres.map((i) => PSEUDOS[i]);
    await pages[roi]
      .getByRole("button", { name: `Descendre ${pseudosClasses[0]}` })
      .click();
    const attendu = [pseudosClasses[1], pseudosClasses[0], pseudosClasses[2]];
    await expect(pages[roi].locator(".rk-rank-name")).toHaveText(attendu);
    await pages[roi]
      .getByRole("button", { name: "Valider le classement" })
      .click();
    for (const page of pages) {
      await expect(page.getByText("Quel était le thème ?")).toBeVisible();
      await expect(page.locator(".rk-rank-name")).toHaveText(attendu);
    }

    // Quatre propositions, dont le vrai thème, jamais d'indication de laquelle.
    for (const i of autres) {
      await expect(pages[i].locator(".rk-option")).toHaveCount(4);
      await expect(
        pages[i].getByRole("button", { name: theme, exact: true }),
      ).toBeVisible();
    }
    // (La révélation de la manche 1 porte légitimement cet indice : on ne le
    // cherche donc qu'avant elle.)
    if (manche === 1) {
      expect(
        reseaux.every((corps) =>
          corps.every((c) => !c.includes("correctIndex")),
        ),
      ).toBe(true);
    }

    // Deux joueurs trouvent, un se trompe : la fin du vote est anticipée.
    const [a, b, c] = autres;
    await pages[a].getByRole("button", { name: theme, exact: true }).click();
    await pages[b].getByRole("button", { name: theme, exact: true }).click();
    await expect(pages[c].getByText("2/3 ont voté")).toBeVisible();
    await pages[c]
      .locator(".rk-option", { hasNotText: theme })
      .first()
      .click();

    for (const page of pages) {
      await expect(page.getByTestId("revealed-theme")).toHaveText(theme);
    }
    // Les deux devineurs +2 chacun, le Roi +2 (un par devineur), l'autre rien.
    for (const i of [a, b, roi]) cumul[PSEUDOS[i]] += 2;
    for (const [pseudo, total] of Object.entries(cumul)) {
      await expect(
        pages[a].locator(".scoreboard-row", { hasText: pseudo }),
      ).toContainText(`${total} pt${total > 1 ? "s" : ""}`);
    }

    if (manche === 1) {
      // Trois joueurs à 2 points partagent la première place, le dernier est 4e.
      await expect(pages[a].locator(".scoreboard-rank")).toHaveText(["1", "1", "1", "4"]);
      await expect(pages[1].getByRole("button", SUIVANTE)).toHaveCount(0);
      await host.getByRole("button", SUIVANTE).click();
    }
  }

  // Deux Rois différents, deux thèmes différents.
  expect(rois[0]).not.toBe(rois[1]);
  expect(themes[0]).not.toBe(themes[1]);

  // Dernière manche : l'hôte lance le classement final pour tout le monde.
  await host.getByRole("button", FINAL).click();
  for (const page of pages) {
    await expect(
      page.getByRole("heading", { name: "Fin de la partie" }),
    ).toBeVisible();
    await expect(page.locator(".scoreboard-row")).toHaveCount(4);
    const texte = await page.locator(".scoreboard-points").allInnerTexts();
    const total = texte
      .map((t) => Number.parseInt(t, 10))
      .reduce((somme, n) => somme + n, 0);
    // Chaque manche : 2 devineurs x 2 points, plus 2 points pour le Roi.
    expect(total).toBe(12);
  }
  for (const page of pages) {
    await page.getByRole("button", { name: "Retour à l'accueil" }).click();
    await expect(page).toHaveURL(/\/rank-king$/);
  }
});

test("Rank King : le temps de vote écoulé révèle le thème sans attendre les absents", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", PSEUDOS);
  await pages[0].getByRole("combobox", { name: "Chrono du vote" }).selectOption("30");
  await expect(pages[1].getByText("30 secondes")).toBeVisible();
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  const roi = await trouverRoi(pages);
  const theme = await themeDuRoi(pages[roi]);
  await pages[roi]
    .getByRole("button", { name: "Valider le classement" })
    .click();

  // Un seul joueur vote (juste) ; les deux autres ne répondent pas.
  const votant = pages.findIndex((_, i) => i !== roi);
  await pages[votant]
    .getByRole("button", { name: theme, exact: true })
    .click();
  await expect(pages[votant].getByRole("timer")).toBeVisible();

  for (const page of pages) {
    await expect(page.getByTestId("revealed-theme")).toHaveText(theme, {
      timeout: 25_000,
    });
  }
  await expect(
    pages[votant].locator(".scoreboard-row", { hasText: PSEUDOS[votant] }),
  ).toContainText("2 pts");
  await expect(
    pages[votant].locator(".scoreboard-row", { hasText: PSEUDOS[roi] }),
  ).toContainText("1 pt");
});

test("Rank King : un rechargement rend au Roi son thème, jamais aux autres, et garde le vote", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", PSEUDOS);
  const reseaux = pages.map(ecouterReseau);
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  const roi = await trouverRoi(pages);
  const theme = await themeDuRoi(pages[roi]);
  const autre = pages.findIndex((_, i) => i !== roi);

  await pages[roi].reload();
  await expect(pages[roi].getByTestId("theme")).toHaveText(theme);
  await pages[autre].reload();
  await expect(pages[autre].getByText("reçoit un thème secret")).toBeVisible();
  await expect(pages[autre].locator("body")).not.toContainText(theme);
  expect(reseaux[autre].some((corps) => corps.includes(theme))).toBe(false);

  await pages[roi]
    .getByRole("button", { name: "Valider le classement" })
    .click();
  const choix = pages[autre].locator(".rk-option").nth(2);
  await choix.click();
  await expect(choix).toHaveAttribute("aria-pressed", "true");
  await pages[autre].reload();
  await expect(pages[autre].locator(".rk-option").nth(2)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(pages[autre].getByText("1/3 ont voté")).toBeVisible();
});

test("Rank King : le Roi quitte en pleine manche, la manche est annulée sans points et la partie continue à 5", async ({
  browser,
}) => {
  const pseudos = [...PSEUDOS, "Eva"];
  const pages = await openLobby(browser, "rank-king", pseudos);
  const [host] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  const roi = await trouverRoi(pages);
  const premierTheme = await themeDuRoi(pages[roi]);

  // L'hôte (s'il n'est pas le Roi) ou un autre joueur garde la main après le départ.
  await confirmerDepart(pages[roi]);
  await expect(pages[roi]).toHaveURL(/\/rank-king$/);

  const restants = pages.filter((_, i) => i !== roi);
  for (const page of restants) {
    await expect(page.getByText("Manche annulée")).toBeVisible();
    await expect(page.getByText("aucun point")).toBeVisible();
  }
  // Seul l'hôte relance, avec un autre Roi et un autre thème.
  const hote = roi === 0 ? restants[0] : host;
  for (const page of restants) {
    await expect(page.getByRole("button", SUIVANTE)).toHaveCount(
      page === hote ? 1 : 0,
    );
  }
  await hote.getByRole("button", SUIVANTE).click();
  const nouveau = await trouverRoi(restants);
  expect(await themeDuRoi(restants[nouveau])).not.toBe(premierTheme);
  for (const page of restants) {
    await expect(
      page.getByRole("heading", { name: /Manche 1\/5/ }),
    ).toBeVisible();
  }
});

test("Rank King : à 4 joueurs, le départ du Roi met fin à la partie, classement chez les 3 restants", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", PSEUDOS);
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  const roi = await trouverRoi(pages);

  await confirmerDepart(pages[roi]);
  const restants = pages.filter((_, i) => i !== roi);
  for (const page of restants) {
    await expect(
      page.getByRole("heading", { name: "Fin de la partie" }),
    ).toBeVisible();
    await expect(page.locator(".scoreboard-row")).toHaveCount(3);
  }
});

test("Rank King : l'hôte met fin à la partie en pleine manche, rien n'est marqué", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", PSEUDOS);
  const [host, guest] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await trouverRoi(pages);

  await expect(guest.getByRole("button", FIN)).toHaveCount(0);
  await host.getByRole("button", FIN).click();
  await host
    .getByRole("dialog")
    .getByRole("button", { name: "Oui, terminer" })
    .click();
  for (const page of pages) {
    await expect(
      page.getByRole("heading", { name: "Fin de la partie" }),
    ).toBeVisible();
    await expect(page.locator(".scoreboard-row")).toHaveCount(4);
    await expect(page.getByText(/[1-9] pts?/)).toHaveCount(0);
  }
});

test("Rank King sans chrono : l'hôte clôt le vote, avec confirmation s'il manque des votes", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "rank-king", PSEUDOS);
  const [host] = pages;
  await expect(host.getByRole("combobox", { name: "Chrono du vote" })).toHaveValue("");
  await expect(pages[1].getByText("Sans chrono")).toBeVisible();
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  const roi = await trouverRoi(pages);
  const theme = await themeDuRoi(pages[roi]);
  await pages[roi].getByRole("button", { name: "Valider le classement" }).click();

  const votant = pages.findIndex((_, i) => i !== roi && i !== 0);
  await pages[votant].getByRole("button", { name: theme, exact: true }).click();
  await expect(host.getByText("1/3 ont voté")).toBeVisible();
  for (const page of pages) await expect(page.getByRole("timer")).toHaveCount(0);
  const clore = { name: "Clore le vote", exact: true };
  for (const page of pages) {
    await expect(page.getByRole("button", clore)).toHaveCount(page === host ? 1 : 0);
  }

  // Annuler la confirmation laisse le vote ouvert, et le choix modifiable.
  await host.getByRole("button", clore).click();
  await host.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();
  await expect(pages[votant].getByText("tant que le vote est ouvert")).toBeVisible();

  await host.getByRole("button", clore).click();
  await host.getByRole("dialog").getByRole("button", { name: "Oui, clore" }).click();
  for (const page of pages) {
    await expect(page.getByTestId("revealed-theme")).toHaveText(theme);
  }
});

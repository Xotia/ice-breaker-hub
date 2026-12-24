import { expect, type Page } from "@playwright/test";
import { openPhone, test } from "./players";

const RETOUR = { name: "← Retour aux jeux", exact: true } as const;

/** Écran d'entrée de chaque jeu du hub, ouvert directement ou par invitation. */
const ENTREES = [
  { jeu: "Spyfall", chemin: "/spyfall" },
  { jeu: "Spyfall, par invitation", chemin: "/spyfall?code=ABCDE" },
  { jeu: "Undercover", chemin: "/undercover" },
  { jeu: "Undercover, par invitation", chemin: "/undercover?code=ABCDE" },
  { jeu: "Rank King", chemin: "/rank-king" },
  { jeu: "Rank King, par invitation", chemin: "/rank-king?code=ABCDE" },
  { jeu: "Blind Test", chemin: "/blind-test" },
  { jeu: "Blind Test, par invitation", chemin: "/blind-test?code=ABCDE" },
  { jeu: "Devine tête", chemin: "/devine-tete" },
  { jeu: "Devine tête, par invitation", chemin: "/devine-tete?code=ABCDE" },
  { jeu: "Faux-Culte", chemin: "/fauxculte" },
  { jeu: "Faux-Culte, par invitation", chemin: "/fauxculte?code=ABCDE" },
  { jeu: "Tout Pile", chemin: "/tout-pile" },
  { jeu: "Time's Up", chemin: "/times-up" },
  { jeu: "Qui suis-je ?", chemin: "/qui-suis-je" },
  { jeu: "Une famille en or", chemin: "/famille-en-or" },
  { jeu: "When I Dream", chemin: "/when-i-dream/" },
  { jeu: "When I Dream, par invitation", chemin: "/when-i-dream/?code=ABCDE" },
];

/** Le bouton est visible, en tête de page, au-dessus du titre du jeu. */
async function verifierPlace(page: Page): Promise<void> {
  const bouton = page.getByRole("button", RETOUR);
  await expect(bouton).toBeVisible();
  const [boite, titre] = await Promise.all([
    bouton.boundingBox(),
    page.locator("h1").first().boundingBox(),
  ]);
  expect(boite && titre && boite.y < titre.y).toBe(true);
  expect(boite!.height).toBeGreaterThanOrEqual(44);
}

for (const { jeu, chemin } of ENTREES) {
  test(`${jeu} : le bouton de retour ramène au choix des jeux`, async ({
    browser,
  }) => {
    const page = await openPhone(browser, chemin);
    await verifierPlace(page);
    await page.getByRole("button", RETOUR).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", { name: /Ice-Breaker/ }),
    ).toBeVisible();
  });
}

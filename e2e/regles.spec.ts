import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openLobby, openPhone, test } from "./players";

// Le bouton « i » à côté du titre de chaque jeu (accueil et salle d'attente).

const bouton = (page: Page) => page.getByRole("button", { name: "Règles du jeu", exact: true });
const fenetre = (page: Page, titre: string) => page.getByRole("dialog", { name: titre, exact: true });
const fermer = (page: Page) =>
  page.getByRole("dialog").getByRole("button", { name: "Fermer", exact: true });

const SECTIONS = ["Le but", "Joueurs et matériel", "Comment jouer", "Qui gagne, et les points"];

const separes = async (a: Locator, b: Locator) => {
  const p = (await a.boundingBox())!;
  const v = (await b.boundingBox())!;
  return v.x >= p.x + p.width || v.x + v.width <= p.x || v.y >= p.y + p.height || v.y + v.height <= p.y;
};

/** À 320 px : 44 px, ni sur le titre ni sur la porte, page pas élargie ; « Fermer » visible. */
async function verifierA320(page: Page, titre: string): Promise<void> {
  const taille = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const b = (await bouton(page).boundingBox())!;
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeLessThanOrEqual(320);
  expect(await separes(bouton(page), page.getByRole("heading", { level: 1 }))).toBe(true);
  const porte = page.getByTestId("exit-door");
  if (await porte.count()) expect(await separes(bouton(page), porte)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await bouton(page).click();
  await expect(fermer(page)).toBeInViewport({ ratio: 1 });
  const boite = (await fenetre(page, titre).boundingBox())!;
  expect(boite.x).toBeGreaterThanOrEqual(0);
  expect(boite.x + boite.width).toBeLessThanOrEqual(320);
  expect(boite.height).toBeLessThanOrEqual(568);
  // Centrée, malgré le `margin: 0` global.
  expect(Math.abs(boite.x - (320 - boite.x - boite.width))).toBeLessThanOrEqual(2);
  expect(Math.abs(boite.y - (568 - boite.y - boite.height))).toBeLessThanOrEqual(2);
  // Le texte défile dans la fenêtre : la dernière ligne est atteignable.
  const derniere = fenetre(page, titre).locator("ul li").last();
  await derniere.scrollIntoViewIfNeeded();
  await expect(derniere).toBeInViewport();
  await expect(fermer(page)).toBeInViewport({ ratio: 1 });
  await fermer(page).click();
  await page.setViewportSize(taille);
}

/** Ouvre, contrôle contenu et accessibilité, puis ferme par le bouton, Échap et l'extérieur. */
async function verifierRegles(page: Page, titre: string): Promise<void> {
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await bouton(page).click();
  await expect(fenetre(page, titre)).toBeVisible();
  await expect(fenetre(page, titre).getByRole("heading", { level: 3 })).toHaveText(SECTIONS);
  await expect(fermer(page)).toBeFocused();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await fermer(page).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(bouton(page)).toBeFocused();

  await bouton(page).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(bouton(page)).toBeFocused();

  await bouton(page).click();
  // Un appui dans le texte ne ferme pas ; à côté de la fenêtre, si.
  await fenetre(page, titre).getByRole("heading", { level: 3 }).first().click();
  await expect(fenetre(page, titre)).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

const ACCUEILS = [
  { jeu: "spyfall", titre: "Spyfall", champ: "Votre pseudo" },
  { jeu: "undercover", titre: "Undercover", champ: "Rejoindre avec un code" },
  { jeu: "rank-king", titre: "Rank King", champ: "Votre pseudo" },
  { jeu: "blind-test", titre: "Blind Test", champ: "Rejoindre avec un code" },
  { jeu: "devine-tete", titre: "Devine tête", champ: "Rejoindre avec un code" },
  { jeu: "tout-pile", titre: "Tout Pile", champ: "Nom de l'équipe A" },
  { jeu: "times-up", titre: "Time's Up", champ: "Nom de l'équipe 1" },
  { jeu: "qui-suis-je", titre: "Qui suis-je ?", champ: "Nom du joueur 1" },
  { jeu: "famille-en-or", titre: "Une famille en or", champ: "Nom de l'équipe 1" },
] as const;

for (const { jeu, titre, champ } of ACCUEILS) {
  test(`${jeu} : les règles depuis l'accueil, saisie conservée`, async ({ page }) => {
    await page.goto(`/${jeu}`);
    await page.getByLabel(champ).fill("AB12");
    await verifierRegles(page, titre);
    await verifierA320(page, titre);
    await expect(page.getByLabel(champ)).toHaveValue("AB12");
  });
}

for (const [jeu, titre] of [
  ["spyfall", "Spyfall"],
  ["undercover", "Undercover"],
  ["rank-king", "Rank King"],
  ["blind-test", "Blind Test"],
  ["devine-tete", "Devine tête"],
] as const) {
  test(`${jeu} : les règles en salle d'attente, et le lancement pendant la lecture`, async ({
    browser,
  }) => {
    const compteur = jeu === "blind-test" ? "Présents" : "Joueurs";
    const [hote, ...autres] = await openLobby(browser, jeu, ["Ana", "Ben", "Chloe", "Dan"], compteur);
    const invite = autres[0];
    for (const page of [hote, invite]) {
      await verifierRegles(page, titre);
      await verifierA320(page, titre);
    }

    await bouton(invite).click();
    await expect(fenetre(invite, titre)).toBeVisible();
    await hote.getByRole("button", { name: "Lancer la partie" }).click();
    await expect(invite).toHaveURL(/\/game$/);
    await expect(invite.getByRole("dialog")).toHaveCount(0);
    // La page n'est pas restée inerte.
    await invite.getByTestId("exit-door").click();
    await expect(invite.getByRole("dialog", { name: "Êtes-vous sûr de vouloir quitter ?" })).toBeVisible();
  });
}

async function salonWhenIDream(browser: Browser): Promise<Page[]> {
  const hote = await openPhone(browser, "/when-i-dream/");
  await hote.getByTestId("home-name-input").fill("Ana");
  await hote.getByTestId("home-create-button").click();
  const code = (await hote.getByTestId("lobby-code").innerText()).trim();
  const pages = [hote];
  for (const pseudo of ["Ben", "Chloe", "Dan"]) {
    const page = await openPhone(browser, `/when-i-dream/?code=${code}`);
    await page.getByTestId("home-name-input").fill(pseudo);
    await page.getByTestId("home-join-button").click();
    pages.push(page);
  }
  await expect(hote.getByTestId("lobby-player")).toHaveCount(4);
  return pages;
}

test("When I Dream : les règles depuis l'accueil, saisie conservée", async ({ page }) => {
  await page.goto("/when-i-dream/");
  await page.getByTestId("home-name-input").fill("Ana");
  await page.getByTestId("home-toggle-join-button").click();
  await page.getByTestId("home-join-code-input").fill("AB12");
  await verifierRegles(page, "When I Dream");
  await verifierA320(page, "When I Dream");
  await expect(page.getByTestId("home-name-input")).toHaveValue("Ana");
  await expect(page.getByTestId("home-join-code-input")).toHaveValue("AB12");
});

test("When I Dream : les règles en salle d'attente, et le lancement pendant la lecture", async ({
  browser,
}) => {
  const [hote, invite] = await salonWhenIDream(browser);
  for (const page of [hote, invite]) {
    await verifierRegles(page, "When I Dream");
    await verifierA320(page, "When I Dream");
  }
  await bouton(invite).click();
  await expect(fenetre(invite, "When I Dream")).toBeVisible();
  await hote.getByTestId("lobby-start-button").click();
  await expect(invite.getByTestId("role-badge")).toBeVisible();
  await expect(invite.getByRole("dialog")).toHaveCount(0);
  await expect(bouton(invite)).toHaveCount(0);
  await invite.getByTestId("role-ready-button").click();
  await expect(invite.getByTestId("role-ready-button")).toBeDisabled();
});

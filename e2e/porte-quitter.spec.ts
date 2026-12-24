import { expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openLobby, test } from "./players";
import { dings, espionnerSons } from "./sons";

// La petite porte « Quitter la partie » : la même dans tous les jeux (étape 20).
// When I Dream a la sienne, vérifiée dans when-i-dream.spec.ts.

const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const porte = (page: Page) => bouton(page, "Quitter la partie");
const question = (page: Page) =>
  page.getByRole("dialog", { name: "Êtes-vous sûr de vouloir quitter ?" });
const repondre = (page: Page, reponse: "Oui" | "Non") =>
  question(page).getByRole("button", { name: reponse, exact: true }).click();
const PERDUE = "La partie en cours sera perdue.";

/**
 * À 320 px : au moins 44 px, en haut à droite, sans recouvrir aucun des
 * éléments donnés ni élargir la page. La fenêtre reprend ensuite sa taille.
 */
async function verifierPorte(page: Page, voisins: Locator[] = []): Promise<void> {
  const taille = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(porte(page)).toHaveCount(1);
  const p = (await porte(page).boundingBox())!;
  expect(p.width).toBeGreaterThanOrEqual(44);
  expect(p.height).toBeGreaterThanOrEqual(44);
  expect(p.y).toBeGreaterThanOrEqual(0);
  expect(p.y).toBeLessThanOrEqual(48);
  expect(p.x + p.width).toBeGreaterThanOrEqual(320 - 24);
  expect(p.x + p.width).toBeLessThanOrEqual(320);
  for (const voisin of voisins) {
    const v = (await voisin.boundingBox())!;
    const separes =
      v.x >= p.x + p.width || v.x + v.width <= p.x || v.y >= p.y + p.height || v.y + v.height <= p.y;
    expect(separes, await voisin.innerText()).toBe(true);
  }
  const depasse = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(depasse).toBeLessThanOrEqual(0);
  await page.setViewportSize(taille);
}

/** La question est lisible par tous et « Non », l'action sûre, a le focus. */
async function ouvrirEtAuditer(page: Page, message: string): Promise<void> {
  await porte(page).click();
  await expect(question(page)).toContainText(message);
  await expect(question(page).getByRole("button")).toHaveText(["Oui", "Non"]);
  await expect(question(page).getByRole("button", { name: "Non" })).toBeFocused();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

for (const jeu of ["spyfall", "undercover", "rank-king", "blind-test", "devine-tete"] as const) {
  test(`${jeu} : la porte en salle d'attente, au chargement et en partie`, async ({ browser }) => {
    const compteur = jeu === "blind-test" ? "Présents" : "Joueurs";
    const pseudos = ["Ana", "Ben", "Chloe", "Dan", "Eli"];
    const [hote, ...autres] = await openLobby(browser, jeu, pseudos, compteur);
    const [partant, curieux] = [autres[0], autres[1]];

    // Salle d'attente : la porte remplace l'ancien bouton, « Non » ne change rien.
    await expect(partant.getByRole("button", { name: "Fin de la partie" })).toHaveCount(0);
    await expect(hote.getByRole("button", { name: "Fin de la partie" })).toBeVisible();
    await verifierPorte(partant, [partant.getByRole("heading", { level: 1 })]);
    await ouvrirEtAuditer(partant, "Vous serez retiré de la liste des joueurs");
    await repondre(partant, "Non");
    await expect(question(partant)).toHaveCount(0);
    await expect(hote.getByText(`${compteur} (5)`)).toBeVisible();

    // Chargement : la page de jeu avant le lancement.
    const salle = curieux.url();
    await curieux.goto(salle.replace(/lobby$/, "game"));
    await expect(curieux.getByText(/^Chargement/)).toBeVisible();
    await verifierPorte(curieux, [curieux.getByRole("heading", { level: 1 })]);
    await curieux.goto(salle);

    await bouton(hote, "Lancer la partie").click();
    await expect(partant).toHaveURL(/\/game$/);
    await expect(porte(partant)).toBeVisible();
    await verifierPorte(partant, [partant.getByRole("heading", { level: 1 })]);
    await porte(partant).click();
    await repondre(partant, "Non");
    await expect(partant).toHaveURL(/\/game$/);

    // « Oui » : retour à l'accueil du jeu, et le serveur a retiré le joueur.
    await porte(partant).click();
    await repondre(partant, "Oui");
    await expect(partant).toHaveURL(new RegExp(`/${jeu}$`));
    await expect(bouton(partant, "Créer une partie")).toBeVisible();
    await hote.reload();
    await expect(porte(hote)).toBeVisible();
    await expect(hote.getByText("Ben", { exact: true })).toHaveCount(0);
  });
}

test("Spyfall : départ non confirmé par le serveur, puis « Quitter quand même »", async ({
  browser,
}) => {
  const [, ben] = await openLobby(browser, "spyfall", ["Ana", "Ben", "Chloe"]);
  // Le message de départ se perd en route : le serveur ne répond jamais.
  await ben.routeWebSocket(/socket\.io/, (ws) => {
    const serveur = ws.connectToServer();
    ws.onMessage((message) => {
      if (!String(message).includes("leave-game")) serveur.send(message);
    });
  });
  // Avant le passage en WebSocket, il partirait par une requête ordinaire.
  await ben.route(/socket\.io/, (route) =>
    route.request().postData()?.includes("leave-game") ? undefined : route.continue(),
  );
  await ben.reload();
  await expect(ben.getByText("Joueurs (3)")).toBeVisible();
  await porte(ben).click();
  await repondre(ben, "Oui");
  const echec = ben.getByRole("dialog", { name: "Départ non confirmé" });
  await expect(echec).toBeVisible();
  await echec.getByRole("button", { name: "Quitter quand même" }).click();
  await expect(ben).toHaveURL(/\/spyfall$/);
});

test("Tout Pile : la porte, « Non » garde la manche, « Oui » l'efface", async ({ page }) => {
  await page.goto("/tout-pile");
  await bouton(page, "Commencer la partie").click();
  const texte = await page.locator(".tp-question-text").innerText();
  await verifierPorte(page, [page.getByRole("heading", { level: 1 }), page.locator(".card").first()]);
  await page.getByPlaceholder("Nombre").fill("100");
  await ouvrirEtAuditer(page, PERDUE);
  await repondre(page, "Non");
  await expect(page.locator(".tp-question-text")).toHaveText(texte);
  await expect(page.getByPlaceholder("Nombre")).toHaveValue("100");

  await porte(page).click();
  await repondre(page, "Oui");
  await expect(page).toHaveURL(/\/tout-pile$/);
  await page.goBack();
  await expect(page.locator(".tp-question-text")).toHaveCount(0);
});

test("Time's Up : le chrono continue pendant la question, plus rien après « Oui »", async ({
  page,
}) => {
  const lireSons = await espionnerSons(page);
  await page.clock.install();
  await page.goto("/times-up");
  await bouton(page, "20 s").click();
  await bouton(page, "Commencer la partie").click();
  await expect(porte(page)).toBeVisible();
  await bouton(page, "C'est parti").click();
  await expect(porte(page)).toBeVisible();
  await bouton(page, "Prêt, lancer le tour").click();
  await verifierPorte(page, [
    page.getByRole("heading", { level: 1 }),
    page.getByTestId("timer"),
    page.getByTestId("carte"),
  ]);

  await porte(page).click();
  await page.clock.runFor(3_000);
  await repondre(page, "Non");
  await expect(page.getByTestId("timer")).toHaveText(/^1[67] s$/);

  await porte(page).click();
  await repondre(page, "Oui");
  await expect(page).toHaveURL(/\/times-up$/);
  const joues = (await lireSons()).length;
  await page.clock.runFor(60_000);
  expect(await lireSons()).toHaveLength(joues);
  expect(dings(await lireSons())).toHaveLength(0);
  await page.goBack();
  await expect(page.getByTestId("timer")).toHaveCount(0);
  await expect(bouton(page, "Commencer la partie")).toBeVisible();
});

test("Qui suis-je ? : la porte entre les tours seulement", async ({ page }) => {
  const lireSons = await espionnerSons(page);
  await page.clock.install();
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto("/qui-suis-je");
  await bouton(page, "30 s").click();
  await bouton(page, "Commencer la partie").click();

  await verifierPorte(page, [page.getByRole("heading", { level: 1 })]);
  await ouvrirEtAuditer(page, PERDUE);
  await repondre(page, "Non");
  await expect(page.getByRole("heading", { name: "Au tour de Joueur 1" })).toBeVisible();

  // Ceux qui font deviner touchent l'écran : aucune porte à presser par erreur.
  await bouton(page, "Je suis prêt").click();
  await expect(page.getByTestId("decompte")).toBeVisible();
  await expect(porte(page)).toHaveCount(0);
  await page.clock.runFor(3_500);
  await expect(page.getByTestId("carte")).toBeVisible();
  await expect(porte(page)).toHaveCount(0);
  await page.clock.fastForward(31_000);

  await expect(page.getByRole("heading", { name: "Temps écoulé !" })).toBeVisible();
  await verifierPorte(page, [page.getByRole("heading", { level: 1 })]);
  await porte(page).click();
  await repondre(page, "Oui");
  await expect(page).toHaveURL(/\/qui-suis-je$/);
  const joues = (await lireSons()).length;
  await page.clock.runFor(60_000);
  expect(await lireSons()).toHaveLength(joues);
  await page.goBack();
  await expect(bouton(page, "Commencer la partie")).toBeVisible();
});

test("Une famille en or : la porte dans les deux vues, sans rien dévoiler", async ({ page }) => {
  await page.goto("/famille-en-or");
  await bouton(page, "Commencer la partie").click();
  const texte = await page.locator(".tp-question-text").innerText();
  const titre = page.getByRole("heading", { level: 1 });
  await verifierPorte(page, [titre, bouton(page, "Montrer le tableau")]);
  await expect(bouton(page, "Fin de la partie")).toBeVisible();
  await ouvrirEtAuditer(page, PERDUE);
  await repondre(page, "Non");
  await expect(page.locator(".tp-question-text")).toHaveText(texte);

  await bouton(page, "Montrer le tableau").click();
  await verifierPorte(page, [titre, bouton(page, "Vue animateur")]);
  await porte(page).click();
  await expect(question(page)).toHaveText(`Êtes-vous sûr de vouloir quitter ?${PERDUE}OuiNon`);
  await expect(page.locator(".feo-answer")).toHaveCount(0);
  await repondre(page, "Non");
  await expect(bouton(page, "Vue animateur")).toBeVisible();

  await porte(page).click();
  await repondre(page, "Oui");
  await expect(page).toHaveURL(/\/famille-en-or$/);
  await page.goBack();
  await expect(page.locator(".tp-question-text")).toHaveCount(0);
  await expect(bouton(page, "Commencer la partie")).toBeVisible();
});

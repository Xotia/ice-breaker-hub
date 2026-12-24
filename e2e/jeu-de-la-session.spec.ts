import { expect, type Browser, type Page } from "@playwright/test";
import { openLobby, openPhone, test } from "./players";

// Un code appartient au jeu qui l'a créé : saisi depuis l'accueil d'un autre
// jeu, il mène dans la salle du bon jeu.

/** Titre de la salle d'attente : le même que sur l'accueil du jeu. */
const TITRES = {
  spyfall: "🕵️ Spyfall",
  undercover: "🕵️ Undercover",
  "rank-king": "👑 Rank King",
  "blind-test": "Blind Test",
  "devine-tete": "Devine tête",
} as const;

const titre = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

/** Saisit `code` depuis l'accueil `/depuis`, comme à la main sur son téléphone. */
async function rejoindre(browser: Browser, depuis: string, code: string, pseudo: string): Promise<Page> {
  const page = await openPhone(browser, `/${depuis}`);
  await page.getByLabel("Votre pseudo").fill(pseudo);
  await page.getByLabel("Rejoindre avec un code").fill(code);
  await page.getByRole("button", { name: "Rejoindre", exact: true }).click();
  return page;
}

const COUPLES = [
  { jeu: "spyfall", depuis: "undercover", lancer: "Lancer la partie" },
  { jeu: "undercover", depuis: "spyfall", lancer: "Lancer la partie" },
  { jeu: "rank-king", depuis: "blind-test", lancer: "Lancer la partie" },
  { jeu: "devine-tete", depuis: "spyfall", lancer: "Lancer la partie" },
] as const;

for (const { jeu, depuis, lancer } of COUPLES) {
  test(`code ${jeu} saisi depuis ${depuis} : le joueur suit la partie`, async ({ browser }) => {
    // Rank King ne se lance qu'à quatre.
    const pseudos = jeu === "rank-king" ? ["Ana", "Dan"] : ["Ana"];
    const [hote] = await openLobby(browser, jeu, pseudos);
    const code = await hote.locator(".session-code").innerText();
    const egare = await rejoindre(browser, depuis, code, "Chloe");
    await expect(titre(egare, TITRES[jeu])).toBeVisible();
    // Arrivé après : sa venue redonne à l'hôte la liste complète.
    const normal = await rejoindre(browser, jeu, code, "Ben");
    await expect(hote.getByText(`Joueurs (${pseudos.length + 2})`)).toBeVisible();

    await hote.getByRole("button", { name: lancer }).click();
    await expect(normal).toHaveURL(new RegExp(`/${jeu}/session/${code}/game`));
    await expect(egare).toHaveURL(new RegExp(`/${jeu}/session/${code}/game`));
  });
}

test("chaque salle d'attente porte le nom de son jeu", async ({ browser }) => {
  for (const jeu of ["spyfall", "undercover", "rank-king", "blind-test", "devine-tete"] as const) {
    const [hote] = await openLobby(browser, jeu, ["Ana"], jeu === "blind-test" ? "Présents" : "Joueurs");
    await expect(titre(hote, TITRES[jeu])).toBeVisible();
    await expect(hote.getByText("Salle d'attente", { exact: true })).toBeVisible();
  }
  const page = await openPhone(browser, "/when-i-dream/");
  await page.getByTestId("home-name-input").fill("Ana");
  await page.getByTestId("home-create-button").click();
  await expect(page.getByTestId("lobby-player-list")).toBeVisible();
  await expect(titre(page, "When I Dream")).toBeVisible();
});

test("la salle d'un autre jeu dit à qui est le code, et laisse sortir", async ({ browser }) => {
  const [hote] = await openLobby(browser, "spyfall", ["Ana"]);
  const code = await hote.locator(".session-code").innerText();
  const invite = await rejoindre(browser, "spyfall", code, "Ben");
  // L'adresse, pas le titre : l'accueil porte le même. Partir avant la fin de
  // la jointure, c'est partir sans identité, et être renvoyé à l'accueil.
  await expect(invite).toHaveURL(new RegExp(`/spyfall/session/${code}/lobby`));

  for (const adresse of ["undercover/session/CODE/lobby", "rank-king/session/CODE/game", "blind-test/session/CODE/lobby"]) {
    await invite.goto(`/${adresse.replace("CODE", code)}`);
    const refus = invite.getByRole("status");
    await expect(refus).toContainText("Ce code est celui d'une partie de Spyfall.");
  }
  // Au-delà du délai de reconnexion (4 s) : le refus reste, sans boucle.
  let requetes = 0;
  invite.on("request", (requete) => {
    if (requete.url().includes("/socket.io/")) requetes += 1;
  });
  await invite.waitForTimeout(5_000);
  expect(requetes).toBeLessThanOrEqual(1);
  await expect(invite.getByRole("status")).toContainText("partie de Spyfall");

  await invite.getByRole("link", { name: "Revenir à l'accueil" }).click();
  await expect(invite).toHaveURL(/:\d+\/$/);
});

test("un code inconnu reste refusé, et le serveur n'accepte que les jeux connus", async ({ browser, request }) => {
  const page = await rejoindre(browser, "undercover", "XXXXX", "Chloe");
  await expect(page.getByRole("alert")).toHaveText("Cette partie n'existe pas. Vérifiez le code.");
  expect((await request.post("/sessions", { data: { game: "tarot" } })).status()).toBe(400);
  const creee = await request.post("/sessions", { data: { game: "spyfall" } });
  const { id } = (await creee.json()) as { id: string };
  expect(await (await request.get(`/sessions/${id}`)).json()).toMatchObject({ game: "spyfall" });
});

test("après une partie de Spyfall finie, un code Spyfall saisi depuis Undercover repart à neuf", async ({
  browser,
}) => {
  const [ana, ben] = await openLobby(browser, "spyfall", ["Ana", "Ben"]);
  await ana.getByRole("button", { name: "Fin de la partie", exact: true }).click();
  await ana.getByRole("dialog").getByRole("button", { name: "Oui, terminer" }).click();
  await expect(ben.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();

  const [hote] = await openLobby(browser, "spyfall", ["Dan"]);
  const code = await hote.locator(".session-code").innerText();
  // Sans recharger la page : le classement fini reste en mémoire.
  await ben.goBack();
  await ben.getByRole("button", { name: "← Retour aux jeux" }).click();
  await ben.getByRole("button", { name: /Undercover/ }).click();
  await ben.getByLabel("Rejoindre avec un code").fill(code);
  await ben.getByRole("button", { name: "Rejoindre", exact: true }).click();
  await expect(ben).toHaveURL(new RegExp(`/spyfall/session/${code}/lobby`));
  await expect(ben.getByText("Joueurs (2)")).toBeVisible();
});

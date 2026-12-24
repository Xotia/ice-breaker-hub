import { expect, type Page } from "@playwright/test";
import { openLobby, test } from "./players";

const ANIMATEUR = "Maxime";
const JOUEURS = ["Ana", "Ben", "Chloe"];
const PSEUDOS = [ANIMATEUR, ...JOUEURS];

const LANCER = { name: "Lancer la partie", exact: true } as const;
const OUVRIR = { name: "Ouvrir les buzzers", exact: true } as const;
const BONNE = { name: "Bonne réponse", exact: true } as const;
const MAUVAISE = { name: "Mauvaise réponse", exact: true } as const;
const PASSER = { name: "Passer l'extrait", exact: true } as const;
const SUIVANT = { name: "Extrait suivant", exact: true } as const;
const FIN = { name: "Fin de la partie", exact: true } as const;
const QUITTER = { name: "Quitter la partie", exact: true } as const;
const DEVENIR = { name: "Devenir animateur", exact: true } as const;

const buzzer = (page: Page) => page.getByTestId("buzzer");

/** Nombre de messages `buzz` réellement envoyés par une page au serveur. */
function compterBuzz(page: Page): { envoyes: () => number } {
  let total = 0;
  page.on("request", (requete) => {
    if (requete.method() === "POST" && requete.url().includes("/socket.io/")) {
      total += (requete.postData()?.match(/\["buzz"/g) ?? []).length;
    }
  });
  return { envoyes: () => total };
}

async function lancerEtOuvrir(pages: Page[]): Promise<void> {
  const [animateur, ...joueurs] = pages;
  await animateur.getByRole("button", LANCER).click();
  for (const page of pages) {
    await expect(page.getByRole("heading", { name: "Extrait 1" })).toBeVisible();
  }
  for (const joueur of joueurs) {
    await expect(buzzer(joueur)).toHaveText("Fermé");
  }
  await animateur.getByRole("button", OUVRIR).click();
  for (const joueur of joueurs) {
    await expect(buzzer(joueur)).toHaveText("Buzzer");
    await expect(buzzer(joueur)).toBeEnabled();
  }
}

async function confirmerDepart(page: Page): Promise<void> {
  await page.getByRole("button", QUITTER).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Oui", exact: true })
    .click();
}

test("Blind Test : du lobby au classement, deux buzz simultanés, un refus, une réouverture, égalités", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "blind-test", PSEUDOS, "Présents");
  const [animateur, ana, ben, chloe] = pages;
  const envois = [ana, ben, chloe].map(compterBuzz);

  // Seul l'animateur (le créateur) lance la partie ; il est le seul à pouvoir y mettre fin.
  await expect(animateur.getByText("Vous êtes l'animateur")).toBeVisible();
  for (const joueur of [ana, ben, chloe]) {
    await expect(joueur.getByRole("button", LANCER)).toHaveCount(0);
    await expect(joueur.getByText(`${ANIMATEUR} anime la partie`)).toBeVisible();
  }
  await lancerEtOuvrir(pages);

  // L'animateur n'a pas de buzzer et n'est pas dans le classement.
  await expect(buzzer(animateur)).toHaveCount(0);
  await expect(animateur.locator(".scoreboard-row")).toHaveCount(3);
  await expect(animateur.locator(".scoreboard-row", { hasText: ANIMATEUR })).toHaveCount(0);
  await expect(ana.getByRole("button", FIN)).toHaveCount(0);

  // Deux buzz presque simultanés : un seul gagnant, le même pour tout le monde.
  // `force` : le second appui part même si le buzzer vient d'être pris, comme un
  // vrai doigt ; sinon Playwright attendrait qu'il se réactive.
  await Promise.all([buzzer(ana).click({ force: true }), buzzer(ben).click({ force: true })]);
  await expect(chloe.getByTestId("buzzer")).toHaveText(/^Pris par (Ana|Ben)$/);
  const gagnant = (await chloe.getByTestId("buzzer").innerText()).replace("Pris par ", "");
  const [pageGagnante, pagePerdante, pseudoPerdant] =
    gagnant === "Ana" ? [ana, ben, "Ben"] : [ben, ana, "Ana"];
  await expect(buzzer(pageGagnante)).toHaveText("À vous");
  await expect(buzzer(pagePerdante)).toHaveText(`Pris par ${gagnant}`);
  await expect(animateur.getByTestId("buzzed-by")).toHaveText(`${gagnant} a buzzé.`);
  // Un contact (pointerdown puis click) n'envoie qu'un seul buzz.
  expect(envois[gagnant === "Ana" ? 0 : 1].envoyes()).toBe(1);

  // Refus : le gagnant est bloqué, les buzzers rouvrent pour les autres.
  await animateur.getByRole("button", MAUVAISE).click();
  await expect(buzzer(pageGagnante)).toHaveText("Bloqué");
  await expect(buzzer(pageGagnante)).toBeDisabled();
  await expect(buzzer(pagePerdante)).toHaveText("Buzzer");
  await expect(buzzer(chloe)).toHaveText("Buzzer");
  await expect(animateur.getByText(`Bloqués pour cet extrait : ${gagnant}.`)).toBeVisible();

  // Chloe buzze au clavier, l'animateur valide : +1 et extrait terminé.
  await buzzer(chloe).focus();
  await chloe.keyboard.press("Enter");
  await expect(buzzer(chloe)).toHaveText("À vous");
  await expect(buzzer(pagePerdante)).toHaveText("Pris par Chloe");
  await animateur.getByRole("button", BONNE).click();
  for (const page of pages) {
    await expect(
      page.locator(".scoreboard-row", { hasText: "Chloe" }),
    ).toContainText("1 pt");
  }
  for (const joueur of [ana, ben, chloe]) {
    await expect(buzzer(joueur)).toHaveText("Terminé");
    await expect(joueur.getByText("Bonne réponse de Chloe : 1 point.")).toBeVisible();
  }

  // Extrait 2 : plus de bloqués. Le joueur refusé tout à l'heure marque à son tour.
  await animateur.getByRole("button", SUIVANT).click();
  for (const joueur of [ana, ben, chloe]) {
    await expect(joueur.getByRole("heading", { name: "Extrait 2" })).toBeVisible();
    await expect(buzzer(joueur)).toHaveText("Fermé");
  }
  await animateur.getByRole("button", OUVRIR).click();
  await expect(buzzer(pageGagnante)).toHaveText("Buzzer");
  await buzzer(pageGagnante).click();
  await animateur.getByRole("button", BONNE).click();
  await expect(
    animateur.locator(".scoreboard-row", { hasText: gagnant }),
  ).toContainText("1 pt");

  // Extrait 3 : passé, aucun point.
  await animateur.getByRole("button", SUIVANT).click();
  await animateur.getByRole("button", OUVRIR).click();
  await animateur.getByRole("button", PASSER).click();
  await expect(animateur.getByText("Extrait passé : aucun point.")).toBeVisible();
  await expect(buzzer(pagePerdante)).toHaveText("Terminé");

  // L'animateur termine la partie : classement final, égalités (1, 1, 3).
  await animateur.getByRole("button", FIN).click();
  await animateur
    .getByRole("dialog")
    .getByRole("button", { name: "Oui, terminer" })
    .click();
  for (const page of pages) {
    await expect(page.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
    await expect(page.locator(".scoreboard-row")).toHaveCount(3);
    await expect(page.locator(".scoreboard-rank")).toHaveText(["1", "1", "3"]);
    await expect(page.locator(".scoreboard-points")).toHaveText(["1 pt", "1 pt", "0 pt"]);
    await expect(page.locator(".scoreboard-row", { hasText: ANIMATEUR })).toHaveCount(0);
    await expect(
      page.locator(".scoreboard-row", { hasText: pseudoPerdant }),
    ).toContainText("0 pt");
  }
});

test("Blind Test : la partie ne se lance pas sans 2 joueurs au moins", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "blind-test", [ANIMATEUR, "Ana"], "Présents");
  await expect(pages[0].getByRole("button", LANCER)).toBeDisabled();
  await expect(pages[0].getByText("Il faut l'animateur et 2 joueurs au moins.")).toBeVisible();
});

test("Blind Test : un rechargement en cours d'extrait rend à chacun sa main, ses commandes et son blocage", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "blind-test", PSEUDOS, "Présents");
  const [animateur, ana, ben] = pages;
  await lancerEtOuvrir(pages);

  await buzzer(ana).click();
  await expect(buzzer(ben)).toHaveText("Pris par Ana");

  // Le joueur qui a la main recharge : il l'a toujours.
  await ana.reload();
  await expect(buzzer(ana)).toHaveText("À vous");
  // Un autre joueur recharge : le buzzer est toujours verrouillé.
  await ben.reload();
  await expect(buzzer(ben)).toHaveText("Pris par Ana");
  await expect(buzzer(ben)).toBeDisabled();
  // L'animateur recharge : il retrouve ses commandes, qui fonctionnent.
  await animateur.reload();
  await expect(animateur.getByTestId("buzzed-by")).toHaveText("Ana a buzzé.");
  await animateur.getByRole("button", MAUVAISE).click();

  // Le blocage survit au rechargement, les autres peuvent buzzer.
  await expect(buzzer(ana)).toHaveText("Bloqué");
  await ana.reload();
  await expect(buzzer(ana)).toHaveText("Bloqué");
  await expect(buzzer(ben)).toHaveText("Buzzer");
  await buzzer(ben).click();
  await expect(buzzer(ana)).toHaveText("Pris par Ben");
});

test("Blind Test : le joueur qui a la main quitte, les buzzers rouvrent ; l'animateur quitte, l'hôte le remplace ; sous 3 personnes la partie finit", async ({
  browser,
}) => {
  const pseudos = [ANIMATEUR, "Ana", "Ben", "Chloe", "Dan", "Eva"];
  const pages = await openLobby(browser, "blind-test", pseudos, "Présents");
  const [animateur, ana, ben, chloe, dan, eva] = pages;
  await lancerEtOuvrir(pages);

  // Ben a la main puis quitte : les buzzers rouvrent pour les autres.
  await buzzer(ben).click();
  await expect(buzzer(chloe)).toHaveText("Pris par Ben");
  await confirmerDepart(ben);
  await expect(ben).toHaveURL(/\/blind-test$/);
  for (const page of [ana, chloe, dan, eva]) {
    await expect(buzzer(page)).toHaveText("Buzzer");
  }
  await expect(animateur.getByText("Buzzers ouverts : en attente d'un buzz.")).toBeVisible();
  await expect(animateur.locator(".scoreboard-row")).toHaveCount(4);

  // L'animateur (aussi hôte) quitte : l'hôte qui prend la suite devient animateur.
  await confirmerDepart(animateur);
  await expect(animateur).toHaveURL(/\/blind-test$/);
  await expect(ana.getByTestId("animator-panel")).toBeVisible();
  await expect(ana.getByText("Vous êtes maintenant l'animateur de la partie.")).toBeVisible();
  await expect(buzzer(ana)).toHaveCount(0);
  for (const page of [ana, chloe, dan, eva]) {
    await expect(page.locator(".scoreboard-row")).toHaveCount(3);
    await expect(page.locator(".scoreboard-row", { hasText: "Ana" })).toHaveCount(0);
  }
  await expect(buzzer(chloe)).toHaveText("Buzzer");
  await expect(ana.getByRole("button", FIN)).toBeVisible();

  // Trois personnes restent après le départ de Dan : on continue. Une de moins : la partie se termine.
  await confirmerDepart(dan);
  await buzzer(chloe).click();
  await ana.getByRole("button", BONNE).click();
  await expect(ana.locator(".scoreboard-row", { hasText: "Chloe" })).toContainText("1 pt");
  await confirmerDepart(chloe);
  await expect(ana.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
  await expect(ana.locator(".scoreboard-row", { hasText: "Chloe" })).toContainText("1 pt");
});

test("Blind Test : l'animateur coupé plus de 60 s reste animateur à son retour ; l'hôte peut le remplacer", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const pages = await openLobby(browser, "blind-test", PSEUDOS, "Présents");
  const [animateur, ana, ben] = pages;
  await lancerEtOuvrir(pages);
  const adresse = animateur.url();
  const contexte = animateur.context();

  // Le téléphone de l'animateur part vers son lecteur de musique, plus de 60 s.
  await animateur.close();
  await expect(ana.getByRole("button", DEVENIR)).toBeVisible({ timeout: 100_000 });
  await expect(ben.getByText("L'animateur est déconnecté")).toBeVisible();
  await expect(ben.getByRole("button", DEVENIR)).toHaveCount(0);

  // Il revient : toujours animateur, avec ses commandes, sans que l'hôte l'ait remplacé.
  const retour = await contexte.newPage();
  await retour.goto(adresse);
  await expect(retour.getByTestId("animator-panel")).toBeVisible();
  await expect(retour.getByText("Buzzers ouverts : en attente d'un buzz.")).toBeVisible();
  await expect(ana.getByRole("button", DEVENIR)).toHaveCount(0);
  await expect(buzzer(ana)).toHaveText("Buzzer");
  await buzzer(ben).click();
  await retour.getByRole("button", MAUVAISE).click();
  await expect(buzzer(ben)).toHaveText("Bloqué");
  // Il peut toujours mettre fin à la partie, sans être hôte.
  await expect(retour.getByRole("button", FIN)).toBeVisible();

  // Il repart ; cette fois l'hôte (Ana) prend sa place avant son retour.
  await retour.close();
  await ana.getByRole("button", DEVENIR).click();
  await expect(ana.getByTestId("animator-panel")).toBeVisible();
  await expect(ana.getByText("Vous êtes maintenant l'animateur de la partie.")).toBeVisible();
  await expect(buzzer(ben)).toHaveText("Bloqué");
  const revenu = await contexte.newPage();
  await revenu.goto(adresse);
  // L'ancien animateur est un joueur : il a un buzzer, plus de commandes.
  await expect(buzzer(revenu)).toHaveText("Buzzer");
  await expect(revenu.getByTestId("animator-panel")).toHaveCount(0);
  await expect(revenu.locator(".scoreboard-row", { hasText: ANIMATEUR })).toHaveCount(1);
  await expect(revenu.locator(".scoreboard-row", { hasText: "Ana" })).toHaveCount(0);
});

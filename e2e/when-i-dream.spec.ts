import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { openPhone, test } from "./players";

// When I Dream tourne dans le backend du hub, sous /when-i-dream/. La nuit est
// raccourcie à 8 s par playwright.config.ts (WHEN_I_DREAM_NIGHT_MS).

const PSEUDOS = ["Ana", "Ben", "Chloe", "Dan"];

function surveillerErreurs(pages: Page[], erreurs: string[]): void {
  for (const page of pages) {
    page.on("pageerror", (err) => erreurs.push(`pageerror: ${err.message}`));
  }
}

/** Le premier joueur crée depuis la carte du hub, les autres rejoignent par le code. */
async function ouvrirSalon(browser: Browser, erreurs: string[]): Promise<Page[]> {
  const host = await openPhone(browser, "/");
  surveillerErreurs([host], erreurs);
  await host.getByRole("button", { name: /When I Dream/ }).click();
  await expect(host).toHaveURL(/\/when-i-dream\/$/);
  await host.getByTestId("home-name-input").fill(PSEUDOS[0]);
  await host.getByTestId("home-create-button").click();
  await expect(host.getByTestId("lobby-code")).toBeVisible();
  const code = (await host.getByTestId("lobby-code").textContent())?.trim() ?? "";
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const pages = [host];
  for (const [rang, pseudo] of PSEUDOS.slice(1).entries()) {
    // Le premier invité tape le code, les suivants arrivent par le lien d'invitation.
    const parLien = rang > 0;
    const page = await openPhone(browser, parLien ? `/when-i-dream/?code=${code}` : "/when-i-dream/");
    surveillerErreurs([page], erreurs);
    await page.getByTestId("home-name-input").fill(pseudo);
    if (parLien) {
      await expect(page.getByTestId("home-join-code-input")).toHaveValue(code);
    } else {
      await page.getByTestId("home-toggle-join-button").click();
      await page.getByTestId("home-join-code-input").fill(code);
    }
    await page.getByTestId("home-join-button").click();
    await expect(page.getByTestId("lobby-code")).toHaveText(code);
    pages.push(page);
  }
  for (const page of pages) {
    await expect(page.getByTestId("lobby-player")).toHaveCount(PSEUDOS.length);
  }
  return pages;
}

/** L'hôte lance, tout le monde est prêt ; renvoie la page du rêveur. */
async function lancerJusqueALaNuit(pages: Page[]): Promise<Page> {
  await pages[0].getByTestId("lobby-start-button").click();
  for (const page of pages) {
    await expect(page.getByTestId("role-badge")).toBeVisible();
  }
  let reveur: Page | undefined;
  for (const page of pages) {
    const role = await page.getByTestId("role-badge").getAttribute("data-role");
    if (role === "dreamer") reveur = page;
  }
  if (!reveur) throw new Error("Aucun rêveur parmi les joueurs.");
  // L'hôte rêve le premier : le deuxième joueur arbitre toute la nuit.
  await expect(pages[1].getByTestId("role-arbiter")).toContainText("Tu es l'arbitre pour toute la nuit");
  await expect(pages[2].getByTestId("role-arbiter")).toContainText(`Arbitre de la nuit : ${PSEUDOS[1]}`);
  for (const page of pages) {
    await page.getByTestId("role-ready-button").click();
  }
  for (const page of pages) {
    await expect(page.getByTestId("night-screen")).toBeVisible();
  }
  return reveur;
}

/** La page qui a les boutons : une seule à la fois. */
async function arbitre(pages: Page[]): Promise<Page> {
  let trouvees: Page[] = [];
  await expect
    .poll(async () => {
      const visibles = await Promise.all(
        pages.map((page) => page.getByTestId("night-mark-found-button").isVisible()),
      );
      trouvees = pages.filter((_, i) => visibles[i]);
      return trouvees.length;
    })
    .toBe(1);
  return trouvees[0]!;
}

/** Tout ce que le serveur envoie à cette page, en WebSocket comme en « polling ». */
function ecouter(page: Page): string[] {
  const recu: string[] = [];
  page.on("websocket", (ws) => ws.on("framereceived", (frame) => recu.push(String(frame.payload))));
  page.on("response", async (res) => {
    if (res.url().includes("/when-i-dream/socket.io")) recu.push(await res.text().catch(() => ""));
  });
  return recu;
}

const DECISIONS = { found: "Trouvé", "mark-wrong": "Mauvaise réponse", pass: "Passé" };

/** Les lignes de l'historique à l'écran, la plus récente en premier : mot puis décision. */
async function attendreHistorique(page: Page, attendu: [string, string][]): Promise<void> {
  const lignes = page.getByTestId("history-entry");
  await expect(lignes).toHaveCount(attendu.length);
  for (const [rang, [mot, decision]] of attendu.entries()) {
    await expect(lignes.nth(rang).getByTestId("history-word")).toHaveText(mot);
    await expect(lignes.nth(rang).getByTestId("history-decision")).toHaveText(decision);
  }
}

/** Position dans la page, indépendante du défilement. */
const hauteurDansLaPage = (bouton: Locator) =>
  bouton.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

/** Ferme la porte en haut de l'écran, puis confirme. */
async function quitter(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Quitter la partie" }).click();
  await expect(page.getByRole("dialog")).toContainText("Êtes-vous sûr de vouloir quitter ?");
  await page.getByRole("button", { name: "Oui" }).click();
  await expect(page.getByTestId("home-create-button")).toBeVisible();
}

test("When I Dream : un arbitre pour toute la nuit, mots cachés au Rêveur, récit coché en direct", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  // Le Rêveur de la première manche est l'hôte ; on écoute avant de lancer.
  const recuParLeReveur = ecouter(pages[0]);
  await pages[0].reload();
  const reveur = await lancerJusqueALaNuit(pages);
  expect(reveur).toBe(pages[0]);
  const esprits = pages.filter((page) => page !== reveur);

  const coche = pages[1];
  const autre = pages[2];
  await expect(coche.getByTestId("night-arbiter")).toContainText("Tu es l'arbitre pour toute la nuit");
  await expect(autre.getByTestId("night-arbiter")).toContainText(`Arbitre de la nuit : ${PSEUDOS[1]}`);

  const mots: string[] = [];
  const boutons = ["found", "found", "mark-wrong", "pass"] as const;
  const historique: [string, string][] = [];
  const trouve = coche.getByTestId("night-mark-found-button");
  let hauteur: number | undefined;
  for (const [rang, nom] of boutons.entries()) {
    expect(await arbitre(pages)).toBe(coche);
    const bouton = coche.getByTestId(
      { found: "night-mark-found-button", "mark-wrong": "night-mark-wrong-button", pass: "night-pass-button" }[nom]!,
    );
    const mot = (await coche.getByTestId("night-word").textContent()) ?? "";
    mots.push(mot);
    await expect(bouton).toBeEnabled();
    hauteur ??= await hauteurDansLaPage(trouve);
    expect(await hauteurDansLaPage(trouve)).toBe(hauteur);
    const boite = (await bouton.boundingBox())!;
    await bouton.click();
    await expect(autre.getByTestId("night-word")).not.toHaveText(mot);
    if (rang === 0) {
      // Second appui involontaire, le mot suivant déjà affiché : sans effet.
      await expect(coche.getByTestId("night-word")).not.toHaveText(mot);
      await expect(bouton).toBeDisabled();
      await coche.mouse.click(boite.x + boite.width / 2, boite.y + boite.height / 2);
    }
    historique.unshift([mot, DECISIONS[nom]]);
    await attendreHistorique(autre, historique);
    await attendreHistorique(coche, historique);
    await expect(reveur.getByTestId("history")).toHaveCount(0);
  }

  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  const cases = coche.getByRole("checkbox");
  await expect(cases).toHaveCount(2);
  await expect(autre.getByTestId("day-screen")).toContainText(`${PSEUDOS[1]}, l'arbitre, coche`);
  await expect(autre.getByRole("checkbox").first()).toBeDisabled();
  await expect(autre.getByTestId("day-submit-recount-button")).toHaveCount(0);
  await cases.nth(0).click();
  await expect(autre.getByRole("checkbox").nth(0)).toBeChecked();
  await cases.nth(1).click();
  await expect(autre.getByRole("checkbox").nth(1)).toBeChecked();

  await attendreHistorique(autre, historique);
  await autre.reload();
  await attendreHistorique(autre, historique);

  await reveur.reload();
  await expect(reveur.getByTestId("day-screen")).toContainText("Raconte ton rêve");
  await expect(reveur.getByTestId("history")).toHaveCount(0);
  await expect(reveur.getByRole("checkbox")).toHaveCount(0);
  await expect(reveur.locator(".day__word-list-item")).toHaveCount(0);
  for (const mot of mots) {
    expect(recuParLeReveur.join("\n")).not.toContain(JSON.stringify(mot));
  }
  expect(recuParLeReveur.join("\n")).not.toContain('"history"');
  // L'écoute fonctionne : l'état du salon est bien passé par là.
  expect(recuParLeReveur.join("\n")).toContain("fairyWords");

  await coche.getByTestId("day-submit-recount-button").click();
  for (const page of pages) {
    await expect(page.getByTestId("day-scores-section")).toBeVisible();
  }
  await expect(reveur.locator(".day__word-list-item")).toHaveText([
    `${mots[0]} — cité`,
    `${mots[1]} — cité`,
  ]);
  await expect(reveur.getByTestId("day-scores-section")).toContainText("bonus tous les Éléments cités");
  // Aux scores, le Rêveur aussi peut vérifier les décisions de l'arbitre.
  await attendreHistorique(reveur, historique);
  // Le mot resté affiché au temps écoulé ne compte pas : 2 à 2, comme l'historique.
  const scores = reveur.getByTestId("day-scores-section");
  await expect(scores).toContainText("2 pour 2 carte(s) côté Croquemitaine");
  await expect(scores).toContainText("Marchand de sable : +4");

  // Manche suivante : Ben rêve, l'arbitre devient la joueuse qui le suit.
  await pages[0].getByTestId("day-next-round-button").click();
  for (const page of pages) await page.getByTestId("role-ready-button").click();
  for (const page of pages) await expect(page.getByTestId("night-screen")).toBeVisible();
  expect(await arbitre(pages)).toBe(autre);
  await attendreHistorique(autre, []);
  await attendreHistorique(pages[0], []);
  await expect(pages[1].getByTestId("history")).toHaveCount(0);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : l'arbitre déconnecté est relayé jusqu'à la fin de la manche", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  await lancerJusqueALaNuit(pages);
  const [, prevu, remplacant] = pages;
  expect(await arbitre(pages)).toBe(prevu);

  // Un rechargement coupe la connexion : la suivante prend le relais, et le garde.
  await prevu.reload();
  await expect(prevu.getByTestId("night-arbiter")).toContainText(`Arbitre de la nuit : ${PSEUDOS[2]}`);
  expect(await arbitre(pages)).toBe(remplacant);
  const mot = (await remplacant.getByTestId("night-word").textContent()) ?? "";
  await remplacant.getByTestId("night-mark-found-button").click();
  await expect(remplacant.getByTestId("night-word")).not.toHaveText(mot);
  expect(await arbitre(pages)).toBe(remplacant);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : la porte, et les départs de l'arbitre, de l'hôte-Rêveur et sous 4 joueurs", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  await pages[1].setViewportSize({ width: 320, height: 640 });
  const reveur = await lancerJusqueALaNuit(pages);
  const premier = await arbitre(pages);

  const porte = premier.getByRole("button", { name: "Quitter la partie" });
  const boite = (await porte.boundingBox())!;
  expect(Math.min(boite.width, boite.height)).toBeGreaterThanOrEqual(44);
  expect(await premier.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    premier.viewportSize()!.width,
  );
  await porte.click();
  await premier.getByRole("button", { name: "Non" }).click();
  await expect(premier.getByRole("dialog")).toBeHidden();
  await expect(premier.getByTestId("night-mark-found-button")).toBeVisible();

  await quitter(premier);
  const restants = pages.filter((page) => page !== premier);
  const suivant = await arbitre(restants);
  expect(suivant).not.toBe(reveur);

  // L'hôte est le Rêveur : la manche s'arrête, un autre devient hôte.
  await quitter(reveur);
  const derniers = restants.filter((page) => page !== reveur);
  for (const page of derniers) {
    await expect(page.getByTestId("day-screen")).toContainText("manche annulée");
  }
  let nouvelHote: Page | undefined;
  await expect
    .poll(async () => {
      for (const page of derniers) {
        if (await page.getByTestId("day-next-round-button").isVisible()) nouvelHote = page;
      }
      return nouvelHote !== undefined;
    })
    .toBe(true);
  await nouvelHote!.getByTestId("day-next-round-button").click();
  for (const page of derniers) {
    await expect(page.getByText("Partie terminée")).toBeVisible();
  }
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : du hub à une manche jusqu'aux scores", async ({ browser }) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const reveur = await lancerJusqueALaNuit(pages);

  // La nuit (8 s) se termine seule : le jour s'ouvre chez tout le monde.
  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  // Personne n'a rien fait : aucun mot trouvé, l'arbitre continue.
  await expect(reveur.getByTestId("day-submit-recount-button")).toHaveCount(0);
  const esprit = pages.find((page) => page !== reveur)!;
  await expect(esprit.getByRole("checkbox")).toHaveCount(0);
  await pages[1].getByRole("button", { name: "Continuer", exact: true }).click();
  for (const page of pages) {
    await expect(page.getByTestId("day-scores-section")).toBeVisible();
  }
  // 0 à 0 : les deux côtés sont à égalité, le Marchand de sable prend son bonus.
  const scores = reveur.getByTestId("day-scores-section");
  await expect(scores).toContainText("Rêveur : +0");
  await expect(scores).toContainText("0 pour 0 carte(s) côté Croquemitaine");
  await expect(scores).toContainText("Marchand de sable : +2");
  await attendreHistorique(reveur, []);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : un joueur qui recharge la page retrouve sa partie", async ({ browser }) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const reveur = await lancerJusqueALaNuit(pages);
  // Un esprit qui n'arbitre pas : son rechargement ne change rien à l'arbitrage.
  const [, coche, esprit] = pages;
  const juge = (await coche.getByTestId("night-word").textContent()) ?? "";
  await coche.getByTestId("night-pass-button").click();
  await attendreHistorique(esprit, [[juge, "Passé"]]);
  await expect(esprit.getByTestId("night-word")).not.toHaveText(juge);

  const motAvant = await esprit.getByTestId("night-word").textContent();
  await esprit.reload();
  await expect(esprit.getByTestId("night-screen")).toBeVisible();
  await expect(esprit.getByTestId("night-word")).toHaveText(motAvant ?? "");
  await attendreHistorique(esprit, [[juge, "Passé"]]);
  await reveur.reload();
  await expect(reveur.getByTestId("night-screen")).toBeVisible();
  await expect(reveur.getByTestId("history")).toHaveCount(0);

  // Même salon : la partie continue pour lui comme pour les autres.
  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : l'hôte copie le code de la partie", async ({ browser }) => {
  const host = await openPhone(browser, "/when-i-dream/");
  await host.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await host.reload();
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const code = (await host.getByTestId("lobby-code").textContent())?.trim() ?? "";

  await host.evaluate(() =>
    document.addEventListener("copy", () => {
      document.title = String((document.activeElement as HTMLTextAreaElement).value);
    }),
  );
  await host.getByRole("button", { name: "Copier", exact: true }).click();
  await expect(host.getByRole("button", { name: "✓ Copié !" })).toBeVisible();
  expect(await host.title()).toBe(code);
});

test("When I Dream : « Rejouer » à trois après un départ explique pourquoi, sans bloquer", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const reveur = await lancerJusqueALaNuit(pages);
  const [host] = pages;
  const parti = pages.slice(1).reverse().find((page) => page !== reveur)!;
  await parti.close();

  await expect(host.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  await host.getByRole("button", { name: "Continuer sans lui" }).click();
  await pages[1].getByTestId("day-submit-recount-button").click();
  await host.getByTestId("day-next-round-button").click();

  await host.getByRole("button", { name: "Rejouer" }).click();
  await expect(host.getByRole("alert")).toContainText("Il faut entre 4 et 10 joueurs pour rejouer (actuellement 3)");
  await quitter(host);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

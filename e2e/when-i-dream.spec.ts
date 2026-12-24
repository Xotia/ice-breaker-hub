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
async function ouvrirSalon(
  browser: Browser,
  erreurs: string[],
  pseudos: string[] = PSEUDOS,
): Promise<Page[]> {
  const host = await openPhone(browser, "/");
  surveillerErreurs([host], erreurs);
  await host.getByRole("button", { name: /When I Dream/ }).click();
  await expect(host).toHaveURL(/\/when-i-dream\/$/);
  await host.getByTestId("home-name-input").fill(pseudos[0]!);
  await host.getByTestId("home-create-button").click();
  await expect(host.getByTestId("lobby-code")).toBeVisible();
  const code = (await host.getByTestId("lobby-code").textContent())?.trim() ?? "";
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const pages = [host];
  for (const [rang, pseudo] of pseudos.slice(1).entries()) {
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
    await expect(page.getByTestId("lobby-player")).toHaveCount(pseudos.length);
  }
  return pages;
}

/** Les joueurs vus depuis le Rêveur tiré au sort, dans l'ordre d'arrivée, en boucle. */
interface Table {
  reveur: Page;
  /** Le joueur qui suit le Rêveur : il arbitre. */
  suivant: Page;
  troisieme: Page;
  quatrieme: Page;
  /** Pseudo du joueur qui occupe une de ces pages. */
  nom: (page: Page) => string;
  /** Une carte Esprit n'est pas distribuée : à 4, une partie sur quatre n'a pas de Croquemitaine. */
  avecCroquemitaine: boolean;
}

/** L'hôte lance, tout le monde est prêt. */
async function lancerJusqueALaNuit(pages: Page[], pseudos: string[] = PSEUDOS): Promise<Table> {
  await pages[0].getByTestId("lobby-start-button").click();
  for (const page of pages) {
    await expect(page.getByTestId("role-badge")).toBeVisible();
  }
  const roles = await Promise.all(
    pages.map((page) => page.getByTestId("role-badge").getAttribute("data-role")),
  );
  const rang = roles.indexOf("dreamer");
  if (rang < 0) throw new Error("Aucun rêveur parmi les joueurs.");
  const [reveur, suivant, troisieme, quatrieme] = pages.map((_, i) => pages[(rang + i) % pages.length]!);
  const nom = (page: Page) => pseudos[pages.indexOf(page)]!;
  await expect(suivant!.getByTestId("role-arbiter")).toContainText("Tu es l'arbitre pour toute la nuit");
  await expect(troisieme!.getByTestId("role-arbiter")).toContainText(`Arbitre de la nuit : ${nom(suivant!)}`);
  for (const page of pages) {
    await page.getByTestId("role-ready-button").click();
  }
  for (const page of pages) {
    await expect(page.getByTestId("night-screen")).toBeVisible();
  }
  return { reveur: reveur!, suivant: suivant!, troisieme: troisieme!, quatrieme: quatrieme!, nom, avecCroquemitaine: roles.includes("boogeyman") };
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

test("When I Dream : le premier Rêveur est tiré au sort, pas forcément l'hôte", async ({
  browser,
}) => {
  // Une partie sur quatre commence par l'hôte : en 8 salons, un invité rêve
  // forcément (à 0,002 % près), sauf si le premier Rêveur est toujours l'hôte.
  let inviteReveur = false;
  for (let essai = 0; essai < 8 && !inviteReveur; essai++) {
    const pages = await ouvrirSalon(browser, []);
    const { reveur } = await lancerJusqueALaNuit(pages);
    inviteReveur = reveur !== pages[0];
    await Promise.all(pages.map((page) => page.context().close()));
  }
  expect(inviteReveur).toBe(true);
});

test("When I Dream : l'hôte règle la durée de la nuit, visible de tous et gardée", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const [hote, invite] = pages as [Page, Page];
  const choix = (nom: string) => hote.getByRole("radio", { name: nom, exact: true });

  // 2 minutes par défaut ; les invités lisent le réglage sans pouvoir le changer.
  await expect(choix("2 min")).toBeChecked();
  await expect(invite.getByTestId("lobby-night-duration")).toHaveText("Durée de la nuit : 2 min");
  await expect(invite.getByRole("radio")).toHaveCount(0);

  // `click` et non `check` : la case ne change qu'à la réponse du serveur.
  await choix("1 min 30").click();
  await expect(choix("1 min 30")).toBeChecked();
  for (const page of pages.slice(1)) {
    await expect(page.getByTestId("lobby-night-duration")).toHaveText("Durée de la nuit : 1 min 30");
  }
  await hote.reload();
  await expect(choix("1 min 30")).toBeChecked();

  // L'hôte part : le suivant reprend la main et trouve le réglage.
  await quitter(hote);
  await expect(invite.getByRole("radio", { name: "1 min 30" })).toBeChecked();
  await invite.getByRole("radio", { name: "3 min" }).click();
  await expect(invite.getByRole("radio", { name: "3 min" })).toBeChecked();
  await expect(pages[2]!.getByTestId("lobby-night-duration")).toHaveText("Durée de la nuit : 3 min");
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : un arbitre pour toute la nuit, mots cachés au Rêveur, récit coché en direct", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  // Le Rêveur est tiré au sort : on écoute tout le monde avant de lancer.
  const recus = pages.map(ecouter);
  for (const page of pages) await page.reload();
  const { reveur, suivant: coche, troisieme: autre, nom: pseudo, avecCroquemitaine } =
    await lancerJusqueALaNuit(pages);
  const recuParLeReveur = recus[pages.indexOf(reveur)]!;

  // L'arbitre a les boutons, sans phrase en plus.
  await expect(coche.getByTestId("night-arbiter")).toHaveCount(0);
  await expect(coche.getByTestId("night-screen")).not.toContainText("arbitre pour toute la nuit");
  await expect(autre.getByTestId("night-arbiter")).toContainText(`Arbitre de la nuit : ${pseudo(coche)}`);

  const mots: string[] = [];
  const boutons = ["found", "found", "mark-wrong", "pass"] as const;
  const historique: [string, string][] = [];
  const trouve = coche.getByTestId("night-mark-found-button");
  let hauteur: number | undefined;
  for (const [rang, choix] of boutons.entries()) {
    expect(await arbitre(pages)).toBe(coche);
    const bouton = coche.getByTestId(
      { found: "night-mark-found-button", "mark-wrong": "night-mark-wrong-button", pass: "night-pass-button" }[choix]!,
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
    historique.unshift([mot, DECISIONS[choix]]);
    await attendreHistorique(autre, historique);
    await attendreHistorique(coche, historique);
    await expect(reveur.getByTestId("history")).toHaveCount(0);
  }

  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  const cases = coche.getByRole("checkbox");
  await expect(cases).toHaveCount(2);
  await expect(autre.getByTestId("day-screen")).toContainText(`${pseudo(coche)}, l'arbitre, coche`);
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
  if (avecCroquemitaine) await expect(scores).toContainText("2 pour 2 carte(s) côté Croquemitaine");
  await expect(scores).toContainText("Marchand de sable : +4");

  // Manche suivante : l'ancien arbitre rêve, l'arbitre devient le joueur qui le suit.
  await pages[0].getByTestId("day-next-round-button").click();
  for (const page of pages) await page.getByTestId("role-ready-button").click();
  for (const page of pages) await expect(page.getByTestId("night-screen")).toBeVisible();
  expect(await arbitre(pages)).toBe(autre);
  await attendreHistorique(autre, []);
  await attendreHistorique(reveur, []);
  await expect(coche.getByTestId("history")).toHaveCount(0);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : l'arbitre déconnecté est relayé jusqu'à la fin de la manche", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const { suivant: prevu, troisieme: remplacant, nom } = await lancerJusqueALaNuit(pages);
  expect(await arbitre(pages)).toBe(prevu);

  // Un rechargement coupe la connexion : la suivante prend le relais, et le garde.
  await prevu.reload();
  await expect(prevu.getByTestId("night-arbiter")).toContainText(`Arbitre de la nuit : ${nom(remplacant)}`);
  expect(await arbitre(pages)).toBe(remplacant);
  const mot = (await remplacant.getByTestId("night-word").textContent()) ?? "";
  await remplacant.getByTestId("night-mark-found-button").click();
  await expect(remplacant.getByTestId("night-word")).not.toHaveText(mot);
  expect(await arbitre(pages)).toBe(remplacant);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : la porte, et les départs de l'arbitre, du Rêveur et sous 4 joueurs", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  await pages[1].setViewportSize({ width: 320, height: 640 });
  const { reveur } = await lancerJusqueALaNuit(pages);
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

  // Le Rêveur part : la manche s'arrête. S'il était l'hôte, un autre le devient.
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
  const { reveur, suivant, avecCroquemitaine } = await lancerJusqueALaNuit(pages);

  // La nuit (8 s) se termine seule : le jour s'ouvre chez tout le monde.
  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  // Personne n'a rien fait : aucun mot trouvé, l'arbitre continue.
  await expect(reveur.getByTestId("day-submit-recount-button")).toHaveCount(0);
  const esprit = pages.find((page) => page !== reveur)!;
  await expect(esprit.getByRole("checkbox")).toHaveCount(0);
  await suivant.getByRole("button", { name: "Continuer", exact: true }).click();
  for (const page of pages) {
    await expect(page.getByTestId("day-scores-section")).toBeVisible();
  }
  // 0 à 0 : les deux côtés sont à égalité, le Marchand de sable prend son bonus.
  const scores = reveur.getByTestId("day-scores-section");
  await expect(scores).toContainText("Rêveur : +0");
  if (avecCroquemitaine) await expect(scores).toContainText("0 pour 0 carte(s) côté Croquemitaine");
  await expect(scores).toContainText("Marchand de sable : +2");
  await attendreHistorique(reveur, []);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : un joueur qui recharge la page retrouve sa partie", async ({ browser }) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  // `esprit` n'arbitre pas : son rechargement ne change rien à l'arbitrage.
  const { reveur, suivant: coche, troisieme: esprit } = await lancerJusqueALaNuit(pages);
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
  const { reveur } = await lancerJusqueALaNuit(pages);
  const [host] = pages;
  const parti = pages.slice(1).reverse().find((page) => page !== reveur)!;
  const presents = pages.filter((page) => page !== parti);
  await parti.close();

  await expect(host.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  await host.getByRole("button", { name: "Continuer sans lui" }).click();
  // L'arbitre est resté, ou a été relayé : un seul téléphone peut valider.
  const valider = (page: Page) => page.getByTestId("day-submit-recount-button");
  let juge: Page | undefined;
  await expect
    .poll(async () => {
      for (const page of presents) if (await valider(page).isVisible()) juge = page;
      return juge !== undefined;
    })
    .toBe(true);
  await valider(juge!).click();
  await host.getByTestId("day-next-round-button").click();

  await host.getByRole("button", { name: "Rejouer" }).click();
  await expect(host.getByRole("alert")).toContainText("Il faut entre 4 et 10 joueurs pour rejouer (actuellement 3)");
  await quitter(host);
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

// Fin de manche : la barre du bas, sans défiler.
const PETIT = { width: 320, height: 568 };
const NOMS_LONGS = ["Maximilienne-Aurelie", "Barthelemy-Alexandre", "Chloe", "Dan"];

test("When I Dream : « Valider le récit » est à l'écran de l'arbitre sans défiler", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  for (const page of pages) await page.setViewportSize(PETIT);
  const { suivant } = await lancerJusqueALaNuit(pages);
  // Trois mots trouvés : la liste à cocher pousse le bas de page hors de l'écran.
  for (let i = 0; i < 3; i++) await suivant.getByTestId("night-mark-found-button").click();
  const valider = suivant.getByTestId("day-submit-recount-button");
  await expect(valider).toBeVisible({ timeout: 30_000 });
  await suivant.evaluate(() => window.scrollTo(0, 0));
  await expect(valider).toBeInViewport({ ratio: 1 });
  await valider.click();
  await expect(suivant.getByTestId("day-scores-section")).toBeVisible();
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : aux scores, chacun sait qui lance la manche suivante, même après un changement d'hôte", async ({
  browser,
}) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs, NOMS_LONGS);
  const [hote, ...autres] = pages as [Page, Page, Page, Page];
  await hote.setViewportSize(PETIT);
  await autres[0].setViewportSize(PETIT);
  const { suivant } = await lancerJusqueALaNuit(pages, NOMS_LONGS);
  await expect(suivant.getByTestId("day-submit-recount-button")).toBeVisible({ timeout: 30_000 });
  // Le bouton arrive inactif : pas d'appui involontaire.
  await hote.evaluate(() => {
    new MutationObserver((_, observateur) => {
      const bouton = document.querySelector<HTMLButtonElement>('[data-testid="day-next-round-button"]');
      if (!bouton) return;
      document.body.dataset.inactifAuDepart = String(bouton.disabled);
      observateur.disconnect();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await suivant.getByTestId("day-submit-recount-button").click();

  const bouton = hote.getByTestId("day-next-round-button");
  for (const taille of [PETIT, { width: 375, height: 812 }]) {
    await hote.setViewportSize(taille);
    await hote.evaluate(() => window.scrollTo(0, 0));
    await expect(bouton).toBeInViewport({ ratio: 1 });
  }
  await expect(hote.locator("body")).toHaveAttribute("data-inactif-au-depart", "true");
  await expect(bouton).toBeEnabled();
  await expect(bouton).toHaveCount(1);
  await expect(hote.getByRole("status").filter({ hasText: "À toi de lancer la suite" })).toBeInViewport();
  for (const page of autres) {
    await expect(page.getByTestId("day-next-round-button")).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: `En attente de ${NOMS_LONGS[0]} pour la manche suivante.` }),
    ).toBeInViewport({ ratio: 1 });
  }

  // À 320 px, rien ne déborde, et le bas de page reste lisible au-dessus de la barre.
  for (const page of [hote, autres[0]]) {
    await page.setViewportSize(PETIT);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PETIT.width);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const historique = (await page.getByTestId("history").boundingBox())!;
    const barre = (await page.getByTestId("day-next-bar").boundingBox())!;
    expect(historique.y + historique.height).toBeLessThanOrEqual(barre.y);
  }

  await quitter(hote);
  const [nouveau, ...restants] = autres;
  await expect(nouveau.getByTestId("day-next-round-button")).toBeInViewport({ ratio: 1 });
  for (const page of restants) {
    await expect(page.getByTestId("day-next-bar")).toContainText(
      `En attente de ${NOMS_LONGS[1]} pour la manche suivante.`,
    );
  }
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

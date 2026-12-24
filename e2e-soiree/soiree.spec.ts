import {
  chromium,
  devices,
  expect,
  firefox,
  test,
  webkit,
  type Browser,
  type Page,
} from "@playwright/test";

// Une soirée à 8 : téléphones et navigateurs mélangés. Chaque partie vérifie en
// plus qu'aucun joueur n'a d'erreur JS ou console, ni d'écran qui déborde.

const PSEUDOS = ["Ana", "Ben", "Chloe", "Dan", "Eva", "Farid", "Gus", "Hana"];
const FIREFOX = "Firefox 360 px";
/** Le téléphone de chaque joueur, dans l'ordre de `PSEUDOS`. */
const TELEPHONES = [
  "iPhone 13",
  "Pixel 5",
  FIREFOX,
  "iPhone SE",
  "Galaxy S9+",
  FIREFOX,
  "iPhone 13",
  "Pixel 5",
];

let navigateurs: { webkit: Browser; chromium: Browser; firefox: Browser };
let joueurs: Page[] = [];
let soucis: string[] = [];

test.beforeAll(async () => {
  navigateurs = {
    webkit: await webkit.launch(),
    chromium: await chromium.launch(),
    firefox: await firefox.launch(),
  };
});

test.afterAll(async () => {
  await Promise.all(Object.values(navigateurs ?? {}).map((n) => n.close()));
});

test.beforeEach(() => {
  joueurs = [];
  soucis = [];
});

test.afterEach(async () => {
  await Promise.all(joueurs.map((page) => page.context().close().catch(() => undefined)));
});

async function ouvrirTelephone(i: number, chemin: string): Promise<Page> {
  const telephone = TELEPHONES[i];
  let navigateur = navigateurs.firefox;
  let options: Parameters<Browser["newContext"]>[0] = {
    viewport: { width: 360, height: 740 },
    hasTouch: true,
  };
  if (telephone !== FIREFOX) {
    navigateur = telephone.startsWith("iPhone") ? navigateurs.webkit : navigateurs.chromium;
    const { viewport, userAgent, isMobile, hasTouch } = devices[telephone];
    options = { viewport, userAgent, isMobile, hasTouch };
  }
  const contexte = await navigateur.newContext({
    ...options,
    baseURL: test.info().config.webServer!.url!.replace("/health", ""),
  });
  const page = await contexte.newPage();
  joueurs.push(page);
  const qui = `${PSEUDOS[i]} (${telephone})`;
  page.on("pageerror", (erreur) => soucis.push(`${qui} erreur JS : ${erreur.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") soucis.push(`${qui} console : ${message.text()}`);
  });
  await page.goto(chemin);
  return page;
}

/** Relève les débordements et garde une capture des quatre premiers joueurs. */
async function verifierEcrans(nom: string): Promise<void> {
  for (const [i, page] of joueurs.entries()) {
    const debord = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (debord > 0) soucis.push(`${PSEUDOS[i]} (${TELEPHONES[i]}) ${nom} : déborde de ${debord} px`);
  }
  for (const [i, page] of joueurs.slice(0, 4).entries()) {
    await page.screenshot({ path: `test-results/soiree/captures/${nom}-${i}.png` });
  }
}

function verifierAucunSouci(): void {
  expect(soucis, soucis.join("\n")).toEqual([]);
}

/** Position du seul joueur chez qui `present` est vrai (Roi, imposteur). */
async function trouverSeul(present: (page: Page) => Promise<number>): Promise<number> {
  let seul = -1;
  await expect
    .poll(async () => (seul = (await Promise.all(joueurs.map(present))).indexOf(1)))
    .toBeGreaterThanOrEqual(0);
  return seul;
}

async function ouvrirSalle(jeu: string, compteur = "Joueurs"): Promise<void> {
  const hote = await ouvrirTelephone(0, `/${jeu}`);
  await hote.getByLabel("Votre pseudo").fill(PSEUDOS[0]);
  await hote.getByRole("button", { name: "Créer une partie" }).click();
  const code = await hote.locator(".session-code").innerText();
  for (let i = 1; i < PSEUDOS.length; i++) {
    const page = await ouvrirTelephone(i, `/${jeu}?code=${code}`);
    await page.getByLabel("Votre pseudo").fill(PSEUDOS[i]);
    await page.getByRole("button", { name: "Rejoindre", exact: true }).click();
  }
  await expect(hote.getByText(`${compteur} (8)`)).toBeVisible();
  await verifierEcrans(`${jeu}-salle`);
}

async function lancerPartie(): Promise<void> {
  await joueurs[0].getByRole("button", { name: "Lancer la partie" }).click();
}

async function terminerPartie(lignes: number): Promise<void> {
  await joueurs[0].getByRole("button", { name: "Fin de la partie", exact: true }).click();
  await joueurs[0].getByRole("dialog").getByRole("button", { name: "Oui, terminer" }).click();
  for (const page of joueurs) {
    await expect(page.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
    await expect(page.locator(".scoreboard-row")).toHaveCount(lignes);
  }
}

test("Spyfall à 8", async () => {
  await ouvrirSalle("spyfall");
  await lancerPartie();
  await expect(joueurs[7].getByRole("heading", { name: "Manche 1" })).toBeVisible();
  await verifierEcrans("spyfall-role");

  // Règle par défaut : d'abord un innocent éliminé, puis tous contre
  // l'imposteur, qui seul démasqué a droit à la devinette.
  const imposteur = await trouverSeul((page) =>
    page.locator(".role-card", { hasText: "Vous êtes l'imposteur" }).count(),
  );
  const elimine = imposteur === 7 ? 6 : 7;
  const ouvrirVote = async () => {
    await joueurs[0].getByRole("button", { name: "Passer au vote" }).click();
    await joueurs[0].getByRole("dialog").getByRole("button", { name: "Oui, voter" }).click();
    for (const page of joueurs) {
      await expect(page.getByText("Qui est l'imposteur ?")).toBeVisible();
    }
  };
  // Nom exact : « Ana » est aussi dans « Hana ».
  const voter = (page: Page, pour: number) =>
    page.getByRole("button", { name: PSEUDOS[pour], exact: true }).click();
  await joueurs[0].getByRole("button", { name: "Démarrer la discussion" }).click();
  await ouvrirVote();
  await verifierEcrans("spyfall-vote");
  for (const [i, page] of joueurs.entries()) await voter(page, i === elimine ? 0 : elimine);
  for (const page of joueurs) {
    await expect(page.getByText(`${PSEUDOS[elimine]} était innocent. La discussion reprend.`)).toBeVisible();
  }
  await verifierEcrans("spyfall-reprise");
  await ouvrirVote();
  for (const [i, page] of joueurs.entries()) {
    if (i === elimine) continue;
    await voter(page, i === imposteur ? [0, 1, 2].find((j) => j !== imposteur)! : imposteur);
  }
  await joueurs[imposteur].locator(".bonus-option").first().click();
  for (const page of joueurs) {
    await expect(page.getByText(/^Fin de la manche 1$/)).toBeVisible();
  }
  await verifierEcrans("spyfall-fin");
  await terminerPartie(8);
  verifierAucunSouci();
});

test("Undercover à 8", async () => {
  await ouvrirSalle("undercover");
  await lancerPartie();
  await expect(joueurs[7].getByText(/Tour 1/)).toBeVisible();
  await verifierEcrans("undercover-role");

  const passer = joueurs[0].getByRole("button", { name: "Passer au vote" });
  const suivante = joueurs[0].getByRole("button", { name: /manche suivante/i });
  let vivants = [...PSEUDOS.keys()];
  // Un éliminé par tour jusqu'aux résultats de la manche.
  for (let tour = 1; vivants.length > 1; tour++) {
    await passer.click();
    await expect(joueurs[vivants[0]].locator(".vote-option").first()).toBeVisible();
    if (tour === 1) await verifierEcrans("undercover-vote");
    const cible = vivants[vivants.length - 1];
    for (const i of vivants) {
      const pour = i === cible ? vivants[0] : cible;
      await joueurs[i].locator(".vote-option", { hasText: PSEUDOS[pour] }).click();
    }
    vivants = vivants.filter((i) => i !== cible);
    await expect.poll(async () => (await suivante.count()) + (await passer.count())).toBeGreaterThan(0);
    if (tour === 1) await verifierEcrans("undercover-banniere");
    if (await suivante.count()) break;
  }
  await expect(suivante).toBeVisible();
  await verifierEcrans("undercover-fin");
  await terminerPartie(8);
  verifierAucunSouci();
});

test("Rank King à 8", async () => {
  await ouvrirSalle("rank-king");
  await joueurs[0].getByRole("combobox", { name: "Nombre de manches" }).selectOption("1");
  await lancerPartie();

  const roi = await trouverSeul((page) => page.getByTestId("theme").count());
  const theme = (await joueurs[roi].getByTestId("theme").innerText()).trim();
  await verifierEcrans("rank-king-classement");
  await joueurs[roi].getByRole("button", { name: "Valider le classement" }).click();
  for (const page of joueurs) {
    await expect(page.getByText("Quel était le thème ?")).toBeVisible();
  }
  await verifierEcrans("rank-king-vote");

  await Promise.all(
    joueurs
      .filter((_, i) => i !== roi)
      .map((page) => page.getByRole("button", { name: theme, exact: true }).click()),
  );
  for (const page of joueurs) {
    await expect(page.getByTestId("revealed-theme")).toHaveText(theme);
  }
  await verifierEcrans("rank-king-fin");
  await joueurs[0].getByRole("button", { name: "Classement final", exact: true }).click();
  for (const page of joueurs) {
    await expect(page.locator(".scoreboard-row")).toHaveCount(8);
  }
  verifierAucunSouci();
});

test("Blind Test : animateur et 7 buzz simultanés, 5 extraits", async () => {
  await ouvrirSalle("blind-test", "Présents");
  await lancerPartie();
  const [animateur, ...buzzeurs] = joueurs;
  const gagnants: string[] = [];
  const libelles = () => Promise.all(buzzeurs.map((p) => p.getByTestId("buzzer").innerText()));

  for (let extrait = 1; extrait <= 5; extrait++) {
    for (const page of buzzeurs) {
      await expect(page.getByRole("heading", { name: `Extrait ${extrait}` })).toBeVisible();
    }
    await animateur.getByRole("button", { name: "Ouvrir les buzzers" }).click();
    for (const page of buzzeurs) {
      await expect(page.getByTestId("buzzer")).toHaveText("Buzzer");
    }
    // Les buzzers se ferment au premier buzz : les autres appuis peuvent échouer.
    await Promise.all(
      buzzeurs.map((p) => p.getByTestId("buzzer").tap({ timeout: 3_000 }).catch(() => undefined)),
    );
    await expect(animateur.getByTestId("buzzed-by")).toBeVisible();

    // Un seul gagnant, et tous les autres voient la même chose.
    await expect
      .poll(async () => (await libelles()).filter((t) => t === "À vous").length)
      .toBe(1);
    const textes = await libelles();
    expect(new Set(textes.filter((t) => t !== "À vous")).size).toBe(1);
    gagnants.push(TELEPHONES[1 + textes.indexOf("À vous")]);
    if (extrait === 1) await verifierEcrans("blind-test-buzz");

    await animateur.getByRole("button", { name: "Bonne réponse", exact: true }).click();
    if (extrait < 5) await animateur.getByRole("button", { name: "Extrait suivant" }).click();
  }
  console.log("gagnants :", gagnants.join(", "));

  await terminerPartie(7);
  const points = await animateur.locator(".scoreboard-points").allInnerTexts();
  expect(points.reduce((somme, texte) => somme + Number.parseInt(texte, 10), 0)).toBe(5);
  verifierAucunSouci();
});

test("When I Dream à 8", async () => {
  const hote = await ouvrirTelephone(0, "/when-i-dream/");
  await hote.getByTestId("home-name-input").fill(PSEUDOS[0]);
  await hote.getByTestId("home-create-button").click();
  const code = (await hote.getByTestId("lobby-code").innerText()).trim();
  for (let i = 1; i < PSEUDOS.length; i++) {
    const page = await ouvrirTelephone(i, `/when-i-dream/?code=${code}`);
    await page.getByTestId("home-name-input").fill(PSEUDOS[i]);
    await page.getByTestId("home-join-button").click();
  }
  for (const page of joueurs) {
    await expect(page.getByTestId("lobby-player")).toHaveCount(8);
  }
  await verifierEcrans("when-i-dream-salle");
  await hote.getByTestId("lobby-start-button").click();

  let reveur: Page | undefined;
  for (const page of joueurs) {
    const badge = page.getByTestId("role-badge");
    await expect(badge).toBeVisible();
    if ((await badge.getAttribute("data-role")) === "dreamer") reveur = page;
  }
  for (const page of joueurs) {
    await page.getByTestId("role-ready-button").click();
  }
  for (const page of joueurs) {
    await expect(page.getByTestId("night-screen")).toBeVisible();
  }
  await verifierEcrans("when-i-dream-nuit");
  // Rêveur tiré au sort : on cherche à l'écran le téléphone de l'arbitre.
  let juge: Page | undefined;
  await expect
    .poll(async () => {
      for (const page of joueurs) {
        if (await page.getByTestId("night-mark-found-button").isVisible()) juge = page;
      }
      return juge !== undefined;
    })
    .toBe(true);
  expect(juge).not.toBe(reveur);
  await juge!.getByTestId("night-mark-found-button").click();
  for (const page of joueurs) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }

  // Un mot trouvé : le même arbitre coche et valide.
  await juge!.getByRole("checkbox").click();
  await verifierEcrans("when-i-dream-recit");
  await juge!.getByTestId("day-submit-recount-button").click();
  for (const page of joueurs) {
    await expect(page.getByTestId("day-scores-section")).toBeVisible();
  }
  await verifierEcrans("when-i-dream-scores");
  verifierAucunSouci();
});

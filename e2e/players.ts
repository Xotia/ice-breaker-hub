import { expect, test as base, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from "@playwright/test";

/** Contextes ouverts par `openPhone`, fermés après chaque test (voir `test`). */
const openContexts = new Set<BrowserContext>();

/**
 * `test` de Playwright, avec une fermeture automatique des contextes ouverts
 * par `openPhone` : sinon ils s'accumulent jusqu'à la fin du worker et la
 * mémoire de la machine s'épuise. Indépendant de `browser` : les specs de
 * logique pure n'ouvrent aucun navigateur.
 */
export const test = base.extend<{ closePhones: void }>({
  closePhones: [
    async ({}, use) => {
      await use();
      const contexts = [...openContexts];
      openContexts.clear();
      await Promise.all(contexts.map((context) => context.close().catch(() => undefined)));
    },
    { auto: true },
  ],
});


/**
 * Ouvre un joueur dans son propre contexte : l'identité est dans
 * `localStorage`. `localhost` est coupé, comme depuis un vrai téléphone.
 */
export async function openPhone(
  browser: Browser,
  path: string,
  options?: BrowserContextOptions,
): Promise<Page> {
  const context = await browser.newContext(options);
  openContexts.add(context);
  await context.route(/^https?:\/\/localhost/, (route) => route.abort());
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

/** Lobby d'Undercover, de Spyfall, de Rank King, de Blind Test ou de Devine tête : le premier joueur crée, les autres rejoignent. */
export async function openLobby(
  browser: Browser,
  game: "undercover" | "spyfall" | "rank-king" | "blind-test" | "devine-tete",
  pseudos: string[],
  /** Intitulé du compteur de la salle d'attente (Blind Test compte aussi l'animateur). */
  compteur = "Joueurs",
): Promise<Page[]> {
  const host = await openPhone(browser, `/${game}`);
  await host.getByLabel("Votre pseudo").fill(pseudos[0]);
  await host.getByRole("button", { name: "Créer une partie" }).click();
  const code = await host.locator(".session-code").innerText();

  const pages = [host];
  for (const pseudo of pseudos.slice(1)) {
    const page = await openPhone(browser, `/${game}?code=${code}`);
    await page.getByLabel("Votre pseudo").fill(pseudo);
    await page.getByRole("button", { name: "Rejoindre", exact: true }).click();
    pages.push(page);
  }
  await expect(host.getByText(`${compteur} (${pseudos.length})`)).toBeVisible();
  return pages;
}

/** L'hôte de Spyfall choisit l'ancienne règle : le premier vote termine la manche. */
export async function choisirUneSeuleAccusation(hote: Page): Promise<void> {
  await hote.getByRole("radio", { name: "Une seule accusation" }).click();
  await expect(hote.getByRole("radio", { name: "Une seule accusation" })).toBeChecked();
}

/** L'hôte de Spyfall arrête la discussion et confirme. */
export async function passerAuVote(hote: Page): Promise<void> {
  await hote.getByRole("button", { name: "Passer au vote" }).click();
  await hote.getByRole("dialog").getByRole("button", { name: "Oui, voter" }).click();
}

/** Position de l'imposteur de Spyfall, d'après la carte de rôle de chaque page. */
export async function trouverImposteur(pages: Page[]): Promise<number> {
  let seul = -1;
  await expect
    .poll(async () => {
      const cartes = await Promise.all(
        pages.map((page) => page.locator(".role-card").innerText()),
      );
      const imposteurs = cartes.flatMap((carte, i) => (carte.includes("Vous êtes l'imposteur") ? [i] : []));
      seul = imposteurs.length === 1 ? imposteurs[0] : -1;
      return seul;
    })
    .toBeGreaterThanOrEqual(0);
  return seul;
}

/**
 * À points égaux, même rang (1, 1, 3), comme au Blind Test. Le classement doit
 * contenir une égalité, sinon l'assertion ne prouverait rien.
 */
export async function verifierRangs(page: Page): Promise<void> {
  await expect(async () => {
    const textes = await page.locator(".scoreboard-points").allInnerTexts();
    const points = textes.map((texte) => Number.parseInt(texte, 10));
    expect(new Set(points).size).toBeLessThan(points.length);
    const rangs = points.map((p) => String(1 + points.filter((autre) => autre > p).length));
    expect(await page.locator(".scoreboard-rank").allInnerTexts()).toEqual(rangs);
  }).toPass({ timeout: 10_000 });
}

export async function cutNetwork(page: Page, ms: number): Promise<void> {
  await page.context().setOffline(true);
  await page.waitForTimeout(ms);
  await page.context().setOffline(false);
}

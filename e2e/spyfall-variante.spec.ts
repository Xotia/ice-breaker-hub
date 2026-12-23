import { expect, type Page } from "@playwright/test";
import { openLobby, passerAuVote, test, trouverImposteur } from "./players";

// Règle « jusqu'à trouver l'imposteur » : un innocent accusé est éliminé et la
// manche continue avec le même lieu et les mêmes rôles.

const DEMARRER = { name: "Démarrer la discussion" };
const DEVINETTE = "Devinez le lieu mystère";
const ELIMINE = "Vous êtes éliminé : vous ne votez plus.";
const UNIQUE = { name: "Une seule accusation" };
const JUSQUAU_BOUT = { name: "Jusqu'à trouver l'imposteur" };

const option = (page: Page, pseudo: string) => page.locator(".vote-option", { hasText: pseudo });

/** Chaque votant désigne `cible`, qui désigne un autre. */
async function voter(pages: Page[], pseudos: string[], votants: number[], cible: number) {
  for (const i of votants) {
    await expect(pages[i].getByText("Qui est l'imposteur ?")).toBeVisible();
    await option(pages[i], pseudos[i === cible ? votants.find((v) => v !== cible)! : cible]).click();
  }
}

/** Tout ce que reçoit une page (le jeu passe par des requêtes longues, pas par WebSocket). */
function ecouter(page: Page): string[] {
  const recu: string[] = [];
  page.on("response", (reponse) => {
    if (!reponse.url().includes("/socket.io/")) return;
    void reponse.text().then((texte) => recu.push(texte), () => undefined);
  });
  return recu;
}

test("Spyfall : un innocent éliminé, la discussion reprend, puis l'imposteur démasqué", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host, invite] = pages;

  // Proposée par défaut, visible de tous, expliquée.
  await expect(host.getByRole("radio", JUSQUAU_BOUT)).toBeChecked();
  await expect(invite.getByText("Jusqu'à trouver l'imposteur")).toBeVisible();
  await expect(invite.getByText(/Un innocent accusé est éliminé/)).toBeVisible();
  await expect(invite.getByRole("radio")).toHaveCount(0);
  await host.getByRole("radio", UNIQUE).click();
  await expect(invite.getByText("Une seule accusation")).toBeVisible();
  await host.getByRole("radio", JUSQUAU_BOUT).click();
  await expect(invite.getByText("Jusqu'à trouver l'imposteur")).toBeVisible();

  const recus = pages.map((page) => ecouter(page));
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  const imposteur = await trouverImposteur(pages);
  const cartes = () => Promise.all(pages.map((p) => p.locator(".sf-role").innerText()));
  const avant = await cartes();
  const [elimine, autre] = [1, 2, 3].filter((i) => i !== imposteur);
  await host.getByRole("button", DEMARRER).click();
  // Un suspect posé avant le vote est gardé.
  await invite.getByRole("button", { name: "Suspect : Ana" }).click();
  await passerAuVote(host);
  await voter(pages, pseudos, [0, 1, 2, 3], elimine);

  const annonce = `${pseudos[elimine]} était innocent. La discussion reprend.`;
  for (const [i, page] of pages.entries()) {
    await expect(page.getByText(annonce)).toBeVisible();
    await expect(page.getByText(ELIMINE)).toHaveCount(i === elimine ? 1 : 0);
    if (i !== elimine) {
      await expect(page.locator(".player-item", { hasText: pseudos[elimine] })).toContainText("Éliminé");
    }
  }
  expect(await cartes()).toEqual(avant);
  await expect(invite.getByRole("button", { name: "Suspect : Ana" })).toHaveAttribute("aria-pressed", "true");

  // Ni lieu, ni activité de l'éliminé, ni imposteur avant la fin.
  const lieu = await pages[autre].locator(".sf-main").innerText();
  const activite = await pages[elimine].locator(".sf-second").innerText();
  for (const [i, recu] of recus.entries()) {
    const tout = recu.join("\n");
    expect(tout).toContain("phase-changed");
    expect(tout).not.toContain('"wasImposter"');
    expect(tout).not.toContain("round-ended");
    if (i !== elimine) expect(tout).not.toContain(JSON.stringify(activite).slice(1, -1));
    if (i === imposteur) expect(tout).not.toContain(JSON.stringify(lieu).slice(1, -1));
  }

  // Rechargement : éliminé, annonce et liste retrouvés.
  await pages[elimine].reload();
  await expect(pages[elimine].getByText(ELIMINE)).toBeVisible();
  await expect(pages[elimine].getByText(annonce)).toBeVisible();

  await passerAuVote(host);
  const votants = [0, 1, 2, 3].filter((i) => i !== elimine);
  await expect(pages[elimine].getByText("Vous ne votez plus. Attendez le résultat.")).toBeVisible();
  await expect(pages[elimine].locator(".vote-option")).toHaveCount(0);
  await expect(option(pages[autre], pseudos[elimine])).toHaveCount(0);
  await expect(pages[autre].getByText("0/3 ont voté")).toBeVisible();
  await pages[elimine].reload();
  await expect(pages[elimine].getByText(ELIMINE)).toBeVisible();
  await expect(pages[elimine].locator(".vote-option")).toHaveCount(0);
  await voter(pages, pseudos, votants, imposteur);

  await expect(pages[imposteur].getByRole("heading", { name: DEVINETTE })).toBeVisible();
  await pages[imposteur].reload();
  await pages[imposteur].locator(".bonus-option").first().click();
  for (const page of pages) {
    await expect(page.getByText("Fin de la manche 1")).toBeVisible();
    await expect(page.locator(".round-reveal")).toContainText(`${pseudos[imposteur]} a été désigné.`);
  }
  // L'éliminé marque comme les autres innocents.
  await expect(host.locator(".scoreboard-row", { hasText: pseudos[elimine] })).toContainText("1 pt");

  // Manche suivante : plus personne d'éliminé.
  await host.getByRole("button", { name: "Manche suivante" }).click();
  await host.getByRole("button", DEMARRER).click();
  await expect(pages[elimine].getByText(ELIMINE)).toHaveCount(0);
  await expect(pages[elimine].getByText(annonce)).toHaveCount(0);
});

test("Spyfall : égalité, puis l'imposteur reste seul avec un innocent et gagne", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host] = pages;
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  const imposteur = await trouverImposteur(pages);
  const [premier, second] = [1, 2, 3].filter((i) => i !== imposteur);
  await host.getByRole("button", DEMARRER).click();

  await passerAuVote(host);
  await host.getByRole("button", { name: "Clore le vote maintenant" }).click();
  for (const page of pages) {
    await expect(page.getByText("Égalité : personne n'est éliminé. La discussion reprend.")).toBeVisible();
  }
  await passerAuVote(host);
  await voter(pages, pseudos, [0, 1, 2, 3], premier);
  await expect(host.getByText(`${pseudos[premier]} était innocent.`)).toBeVisible();
  await passerAuVote(host);
  await voter(pages, pseudos, [0, 1, 2, 3].filter((i) => i !== premier), second);

  for (const page of pages) {
    await expect(page.getByText("Fin de la manche 1")).toBeVisible();
    await expect(page.locator(".round-reveal")).toContainText(
      `${pseudos[second]} a été désigné. Il ne restait que l'imposteur et un innocent.`,
    );
    await expect(page.getByRole("heading", { name: DEVINETTE })).toHaveCount(0);
  }
  await expect(host.locator(".scoreboard-row", { hasText: pseudos[imposteur] })).toContainText("1 pt");
});

test("Spyfall, une seule accusation : un innocent désigné termine la manche", async ({ browser }) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host] = pages;
  await host.getByRole("radio", UNIQUE).click();
  await host.reload();
  await expect(host.getByRole("radio", UNIQUE)).toBeChecked();
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  const imposteur = await trouverImposteur(pages);
  const innocent = [1, 2, 3].find((i) => i !== imposteur)!;
  await host.getByRole("button", DEMARRER).click();
  await passerAuVote(host);
  await voter(pages, pseudos, [0, 1, 2, 3], innocent);

  for (const page of pages) {
    await expect(page.getByText("Fin de la manche 1")).toBeVisible();
    await expect(page.getByText("Il ne restait que")).toHaveCount(0);
  }
});

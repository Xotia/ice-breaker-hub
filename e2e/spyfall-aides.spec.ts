import { expect, type Page } from "@playwright/test";
import { choisirUneSeuleAccusation, openLobby, passerAuVote, test, trouverImposteur } from "./players";

// Repères « suspect » et lieux barrés : sur l'appareil, pour soi seul.

const AFFICHER = { name: "Afficher la liste des lieux" };
const lieux = (page: Page) => page.locator(".location-list .bonus-option");
const lieu = (page: Page, nom: string) =>
  page.locator(".location-list").getByRole("button", { name: nom, exact: true });
const suspect = (page: Page, pseudo: string) =>
  page.getByRole("button", { name: `Suspect : ${pseudo}` });

async function discuter(pages: Page[]): Promise<void> {
  await pages[0].getByRole("button", { name: "Démarrer la discussion" }).click();
  for (const page of pages) {
    await expect(page.getByRole("button", AFFICHER)).toBeVisible();
  }
}

async function lancer(pseudos: string[], browser: Parameters<typeof openLobby>[0]) {
  const pages = await openLobby(browser, "spyfall", pseudos);
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  for (const page of pages) {
    await expect(page.locator(".role-card")).toBeVisible();
  }
  return pages;
}

async function sansDebordement(page: Page): Promise<void> {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test("Spyfall : repères et lieux barrés, gardés au rechargement, jamais envoyés", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  // Ni repère ni liste en salle d'attente.
  await expect(pages[0].getByRole("button", { name: /^Suspect/ })).toHaveCount(0);
  await expect(pages[0].getByRole("button", AFFICHER)).toHaveCount(0);
  await choisirUneSeuleAccusation(pages[0]);
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  const imposteur = await trouverImposteur(pages);
  await discuter(pages);

  // Même liste pour l'imposteur et les innocents, repliée au départ.
  const listes: string[] = [];
  for (const page of pages) {
    await expect(page.getByRole("button", AFFICHER)).toHaveAttribute("aria-expanded", "false");
    await expect(lieux(page).first()).toBeHidden();
    await page.getByRole("button", AFFICHER).click();
    await expect(lieux(page)).toHaveCount(54);
    listes.push(await page.locator(".location-list").innerHTML());
  }
  expect(new Set(listes).size).toBe(1);

  // L'innocent observé : tout ce qu'il envoie est relevé.
  const moi = pages[(imposteur + 1) % 3];
  const moiPseudo = pseudos[(imposteur + 1) % 3];
  const [cible, autre] = pseudos.filter((p) => p !== moiPseudo);
  const envois: string[] = [];
  moi.on("websocket", (ws) => ws.on("framesent", (f) => envois.push(String(f.payload))));
  moi.on("request", (r) => envois.push(`${r.url()} ${r.postData() ?? ""}`));
  await moi.reload();
  await moi.getByRole("button", AFFICHER).click();
  await expect(lieux(moi)).toHaveCount(54);
  await moi.waitForTimeout(1_000);
  expect(envois.join("\n")).toContain("join-session");
  const avant = envois.filter((e) => e !== "3").length;

  await expect(suspect(moi, moiPseudo)).toHaveCount(0);
  await expect(suspect(moi, cible)).toHaveAttribute("aria-pressed", "false");
  await suspect(moi, cible).click();
  await suspect(moi, autre).click();
  await suspect(moi, autre).click();
  await expect(suspect(moi, cible)).toContainText("Suspect");
  await expect(suspect(moi, autre)).toHaveAttribute("aria-pressed", "false");
  await lieu(moi, "Plage").click();
  await lieu(moi, "Banque").click();
  await lieu(moi, "Banque").click();
  await expect(lieu(moi, "Plage")).toHaveAttribute("aria-pressed", "true");
  await expect(lieu(moi, "Plage")).toHaveCSS("text-decoration-line", "line-through");
  await expect(lieu(moi, "Banque")).toHaveAttribute("aria-pressed", "false");
  await moi.waitForTimeout(500);
  expect(envois.filter((e) => e !== "3").length).toBe(avant);

  // 320 px : pas de débordement, cibles d'au moins 44 px.
  await moi.setViewportSize({ width: 320, height: 700 });
  await sansDebordement(moi);
  for (const bouton of [suspect(moi, cible), lieu(moi, "Plage"), moi.getByRole("button", { name: "Masquer la liste des lieux" })]) {
    expect((await bouton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  await moi.reload();
  await expect(suspect(moi, cible)).toHaveAttribute("aria-pressed", "true");
  await moi.getByRole("button", AFFICHER).click();
  await expect(lieu(moi, "Plage")).toHaveAttribute("aria-pressed", "true");
  // Les autres ne voient rien.
  const voisin = pages[pseudos.indexOf(cible)];
  await expect(voisin.getByRole("button", { name: /^Suspect/, pressed: true })).toHaveCount(0);
  await expect(voisin.locator('.location-list [aria-pressed="true"]')).toHaveCount(0);

  // Au vote : rappel sans voix donnée, plus de repère à toucher.
  await passerAuVote(pages[0]);
  const option = moi.locator(".vote-option", { hasText: cible });
  await expect(option).toContainText("Suspect");
  await expect(moi.locator(".vote-option", { hasText: autre })).not.toContainText("Suspect");
  await expect(moi.getByRole("button", { name: /^Suspect :/ })).toHaveCount(0);
  await expect(moi.getByText("0/3 ont voté")).toBeVisible();
  await expect(lieu(moi, "Plage")).toHaveAttribute("aria-pressed", "true");
  await sansDebordement(moi);

  // Manche suivante : tout est remis à zéro, l'ancienne clé effacée.
  await pages[0].getByRole("button", { name: "Clore le vote maintenant" }).click();
  await pages[0].getByRole("button", { name: "Manche suivante" }).click();
  await expect(moi.getByRole("heading", { name: "Manche 2" })).toBeVisible();
  await discuter(pages);
  await expect(moi.getByRole("button", { name: /^Suspect/, pressed: true })).toHaveCount(0);
  await moi.getByRole("button", AFFICHER).click();
  await expect(moi.locator('.location-list [aria-pressed="true"]')).toHaveCount(0);
  const cles = await moi.evaluate(() => Object.keys(localStorage).filter((c) => c.startsWith("spyfall:")));
  expect(cles).toEqual([]);
});

test("Spyfall : un joueur parti quitte les suspects ; les lieux barrés suivent la devinette", async ({
  browser,
}) => {
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await lancer(pseudos, browser);
  const imposteur = await trouverImposteur(pages);
  await discuter(pages);
  const devin = pages[imposteur];
  // Un innocent autre que l'hôte s'en va, après avoir été soupçonné.
  const partant = imposteur === 3 ? 2 : 3;
  await suspect(devin, pseudos[partant]).click();
  await devin.getByRole("button", AFFICHER).click();
  await lieu(devin, "Plage").click();
  await pages[partant].getByRole("button", { name: "Quitter la partie" }).click();
  await pages[partant].getByRole("dialog").getByRole("button", { name: "Oui", exact: true }).click();
  await expect(suspect(devin, pseudos[partant])).toHaveCount(0);

  await passerAuVote(pages[0]);
  await expect(devin.getByText("Qui est l'imposteur ?")).toBeVisible();
  await expect(devin.locator(".vote-option", { hasText: "Suspect" })).toHaveCount(0);
  for (const [i, page] of pages.entries()) {
    if (i === partant) continue;
    const pour = i === imposteur ? [0, 1, 2].find((j) => j !== imposteur && j !== partant)! : imposteur;
    await page.locator(".vote-option", { hasText: pseudos[pour] }).click();
  }
  const barre = devin.getByRole("button", { name: "Plage, barré" });
  await expect(barre).toHaveCSS("text-decoration-line", "line-through");
  await barre.click();
  await expect(devin.locator(".round-reveal")).toContainText("« Plage »");
});

test("Spyfall : liste des lieux indisponible puis retrouvée ; stockage refusé", async ({
  browser,
}) => {
  const pages = await lancer(["Ana", "Ben", "Chloe"], browser);
  const [host] = pages;
  await host.context().route("**/api/spyfall/locations", (route) => route.abort());
  await host.addInitScript(() => {
    const ecrire = Storage.prototype.setItem;
    Storage.prototype.setItem = function (cle, valeur) {
      if (cle.startsWith("spyfall:marks:")) throw new Error("refusé");
      ecrire.call(this, cle, valeur);
    };
  });
  await host.reload();
  await discuter(pages);
  await host.getByRole("button", AFFICHER).click();
  await expect(host.getByText("La liste des lieux n'a pas pu être chargée.")).toBeVisible();
  await host.context().unroute("**/api/spyfall/locations");
  await host.getByRole("button", { name: "Réessayer" }).click();
  await expect(lieux(host)).toHaveCount(54);
  // Sans stockage, les repères marchent le temps de la page.
  await lieu(host, "Plage").click();
  await suspect(host, "Ben").click();
  await expect(lieu(host, "Plage")).toHaveAttribute("aria-pressed", "true");
  await expect(suspect(host, "Ben")).toHaveAttribute("aria-pressed", "true");
});

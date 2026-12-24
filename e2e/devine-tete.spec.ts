import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openLobby, openPhone, test } from "./players";

const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const nom = (page: Page) => page.getByTestId("carte");

async function auditer(page: Page, ecran: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id), ecran).toEqual([]);
  const depasse = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(depasse, ecran).toBeLessThanOrEqual(0);
}

async function trouver(page: Page): Promise<void> {
  await bouton(page, "J'ai trouvé").click();
  await page.getByRole("dialog").getByRole("button", { name: "Oui, j'ai trouvé" }).click();
}

const lireNoms = async (pages: Page[]) => {
  for (const page of pages) await expect(nom(page)).toBeVisible();
  return Promise.all(pages.map((page) => nom(page).innerText()));
};

test("Devine tête : réglages, noms, rechargement, points, départ et cumul", async ({ browser }) => {
  const pages = await openLobby(browser, "devine-tete", ["Ana", "Ben", "Chloe"]);
  const [ana, ben, chloe] = pages;
  const code = await ana.locator(".session-code").innerText();

  // Réglages de l'hôte, lus par tous ; « On rejoue » désactivé par défaut.
  const rejoue = (page: Page) => page.getByLabel("On rejoue après un oui");
  await expect(rejoue(ben)).not.toBeChecked();
  await expect(rejoue(ben)).toBeDisabled();
  for (const categorie of [/Personnes célèbres/, /Personnages de fiction/, /Objets/]) {
    await ana.getByLabel(categorie).click();
    await expect(ben.getByLabel(categorie)).not.toBeChecked();
  }
  await expect(ana.getByLabel(/Animaux/)).toBeDisabled();
  await rejoue(ana).click();
  await expect(rejoue(ben)).toBeChecked();
  await expect(ben.getByText("Après un « oui », le même joueur pose une autre question.")).toBeVisible();
  await auditer(ben, "salle d'attente");

  await bouton(ana, "Lancer la partie").click();
  // Le temps de retourner le téléphone : pas de nom pendant le décompte.
  await expect(ben.getByText(/Ne regardez pas/)).toBeVisible();
  await expect(nom(ben)).toHaveCount(0);
  const noms = await lireNoms(pages);
  expect(new Set(noms).size).toBe(3);
  for (const n of noms) expect(n).toMatch(/^Une? /);
  await auditer(ben, "nom");

  await ben.reload();
  await expect(nom(ben)).toHaveText(noms[1]);

  // « Non » à la confirmation : rien n'est compté.
  await bouton(ben, "J'ai trouvé").click();
  await ben.getByRole("dialog").getByRole("button", { name: "Non" }).click();
  await expect(ana.getByText("0 sur 3 ont trouvé")).toBeVisible();
  await trouver(ben);
  await expect(ben.getByText("Trouvé, 1er : 3 points")).toBeVisible();
  await expect(nom(ben)).toHaveText(noms[1]);
  await trouver(chloe);
  await expect(chloe.getByText("Trouvé, 2e : 2 points")).toBeVisible();

  // Ana n'a pas trouvé quand l'hôte termine : rien.
  await bouton(ana, "Terminer la manche").click();
  await ana.getByRole("dialog").getByRole("button", { name: "Oui, terminer" }).click();
  const lignes = chloe.getByTestId("classement-manche").getByRole("listitem");
  await expect(lignes).toHaveText([
    new RegExp(`1.*Ben.*${noms[1]}.*\\+3`),
    new RegExp(`2.*Chloe.*${noms[2]}.*\\+2`),
    new RegExp(`–.*Ana.*${noms[0]}.*\\+0`),
  ]);
  await auditer(chloe, "classement de la manche");

  await bouton(ana, "Manche suivante").click();
  const suivants = await lireNoms(pages);
  expect(suivants.filter((n) => noms.includes(n))).toEqual([]);

  // Un arrivant attend la manche suivante ; un départ ne bloque pas celle-ci.
  const dan = await openPhone(browser, `/devine-tete?code=${code}`);
  await dan.getByLabel("Votre pseudo").fill("Dan");
  await bouton(dan, "Rejoindre").click();
  await expect(dan.getByText("Vous jouerez à la suivante.", { exact: false })).toBeVisible();
  await bouton(chloe, "Quitter la partie").click();
  await chloe.getByRole("dialog").getByRole("button", { name: "Oui" }).click();
  await expect(ana.getByText("0 sur 2 ont trouvé")).toBeVisible();
  await trouver(ana);
  await trouver(ben);

  // Barème de la manche à trois au départ, cumulé.
  const total = ana.locator(".card", { hasText: "Total" }).getByRole("listitem");
  await expect(total).toHaveText([/Ben.*5 pts/, /Ana.*3 pts/, /Chloe \(parti\).*2 pts/, /Dan.*0 pt/]);

  await bouton(ana, "Fin de la partie").click();
  await ana.getByRole("dialog").getByRole("button", { name: "Oui, terminer" }).click();
  await expect(dan.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
  await ben.reload();
  await expect(ben.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
});

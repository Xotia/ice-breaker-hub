import { expect, type Page } from "@playwright/test";
import { SPYFALL_LOCATIONS } from "../apps/backend/src/games/spyfall/data/spyfall-locations";
import { choisirUneSeuleAccusation, openLobby, passerAuVote, test, trouverImposteur } from "./players";

// La carte de rôle ne doit pas désigner l'imposteur de loin : même mise en page,
// mêmes couleurs et même hauteur pour les deux rôles.

const LARGEURS = [320, 375, 1280];
const MASQUER = { name: "Masquer mon rôle" };
const AFFICHER = { name: "Afficher mon rôle" };

/** Taille de la carte et style de chacun de ses éléments. */
function aspect(page: Page) {
  return page.locator(".sf-role").evaluate((carte) => ({
    largeur: carte.getBoundingClientRect().width,
    hauteur: carte.getBoundingClientRect().height,
    elements: [carte, ...carte.querySelectorAll("*")].map((el) => {
      const style = getComputedStyle(el);
      return [
        el.className,
        style.color,
        style.backgroundColor,
        style.borderTopColor,
        style.fontSize,
        el.getBoundingClientRect().height,
      ].join(" | ");
    }),
  }));
}

/** Les textes qui ne tiennent pas dans leur emplacement. */
const debords = (page: Page) =>
  page.locator(".sf-role .sf-slot").evaluateAll((slots) =>
    slots
      .filter((s) => s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1)
      .map((s) => s.textContent),
  );

test("Spyfall : la carte est la même pour les deux rôles ; la masquer garde sa taille", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "spyfall", ["Ana", "Ben", "Chloe"]);
  await choisirUneSeuleAccusation(pages[0]);
  await pages[0].getByRole("button", { name: "Lancer la partie" }).click();
  const i = await trouverImposteur(pages);
  const imposteur = pages[i];
  const innocent = pages[(i + 1) % 3];
  await expect(imposteur.locator(".sf-role li")).toHaveCount(3);

  for (const width of LARGEURS) {
    for (const page of [imposteur, innocent]) await page.setViewportSize({ width, height: 800 });
    expect(await aspect(imposteur), `${width} px`).toEqual(await aspect(innocent));
    for (const page of [imposteur, innocent]) {
      expect(await debords(page), `${width} px`).toEqual([]);
    }
  }

  // Les plus longs lieux et activités tiennent aussi, aux trois largeurs.
  const textes = [
    [".sf-main", SPYFALL_LOCATIONS.map((l) => l.name)],
    [".sf-second", SPYFALL_LOCATIONS.flatMap((l) => l.activities)],
  ] as const;
  for (const width of LARGEURS) {
    await innocent.setViewportSize({ width, height: 800 });
    for (const [selecteur, valeurs] of textes) {
      const trop = await innocent.locator(selecteur).evaluate(
        (slot, liste) => {
          const origine = slot.textContent;
          const trop = liste.filter((texte) => {
            slot.textContent = texte;
            return slot.scrollHeight > slot.clientHeight + 1 || slot.scrollWidth > slot.clientWidth + 1;
          });
          slot.textContent = origine;
          return trop;
        },
        [...valeurs],
      );
      expect(trop, `${selecteur} à ${width} px`).toEqual([]);
    }
  }

  // Masquée : plus rien à lire, même taille, et encore après un rechargement.
  await innocent.setViewportSize({ width: 320, height: 800 });
  const lieu = await innocent.locator(".sf-main").innerText();
  const hauteur = (await aspect(innocent)).hauteur;
  await innocent.getByRole("button", MASQUER).click();
  await expect(innocent.locator(".sf-main")).toBeHidden();
  await expect(innocent.getByText("Rôle masqué")).toBeVisible();
  expect((await aspect(innocent)).hauteur).toBe(hauteur);
  await innocent.reload();
  await expect(innocent.getByRole("button", AFFICHER)).toBeVisible();
  await expect(innocent.getByText(lieu, { exact: true })).toBeHidden();
  await innocent.getByRole("button", AFFICHER).click();
  await expect(innocent.locator(".sf-main")).toHaveText(lieu);

  // La manche suivante s'ouvre carte visible.
  await innocent.getByRole("button", MASQUER).click();
  await pages[0].getByRole("button", { name: "Démarrer la discussion" }).click();
  await passerAuVote(pages[0]);
  await pages[0].getByRole("button", { name: "Clore le vote maintenant" }).click();
  await pages[0].getByRole("button", { name: "Manche suivante" }).click();
  await expect(innocent.getByRole("heading", { name: "Manche 2" })).toBeVisible();
  await expect(innocent.getByRole("button", MASQUER)).toBeVisible();
  await expect(innocent.locator(".sf-main")).toBeVisible();
});

test("Les boutons sans variante de couleur ne sont pas presque blancs", async ({ browser }) => {
  const [host] = await openLobby(browser, "spyfall", ["Ana"]);
  await host.goto("/undercover?code=ABCDE");
  await expect(host.getByRole("button", { name: "Rejoindre" })).toHaveCSS(
    "background-color",
    "rgb(179, 32, 44)",
  );
  await host.goto("/undercover");
  await expect(host.getByRole("button", { name: "Rejoindre" })).toHaveCSS(
    "background-color",
    "rgb(34, 38, 58)",
  );
});

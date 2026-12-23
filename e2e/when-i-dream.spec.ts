import { expect, type Browser, type Page } from "@playwright/test";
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
  for (const page of pages) {
    await page.getByTestId("role-ready-button").click();
  }
  for (const page of pages) {
    await expect(page.getByTestId("night-screen")).toBeVisible();
  }
  return reveur;
}

test("When I Dream : du hub à une manche jusqu'aux scores", async ({ browser }) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const reveur = await lancerJusqueALaNuit(pages);

  // La nuit (8 s) se termine seule : le jour s'ouvre chez tout le monde.
  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  const nombreDeMots = await reveur.locator(".day__word-list-item").count();
  if (nombreDeMots > 0) {
    await reveur.getByTestId("day-recount-count-input").fill(String(nombreDeMots));
  }
  await reveur.getByTestId("day-submit-recount-button").click();
  for (const page of pages) {
    await expect(page.getByTestId("day-scores-section")).toBeVisible();
  }
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

test("When I Dream : un joueur qui recharge la page retrouve sa partie", async ({ browser }) => {
  const erreurs: string[] = [];
  const pages = await ouvrirSalon(browser, erreurs);
  const reveur = await lancerJusqueALaNuit(pages);
  const esprit = pages.find((page) => page !== reveur);
  if (!esprit) throw new Error("Aucun esprit parmi les joueurs.");

  const motAvant = await esprit.getByTestId("night-word").textContent();
  await esprit.reload();
  await expect(esprit.getByTestId("night-screen")).toBeVisible();
  await expect(esprit.getByTestId("night-word")).toHaveText(motAvant ?? "");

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
  await reveur.getByTestId("day-submit-recount-button").click();
  await host.getByTestId("day-next-round-button").click();

  await host.getByRole("button", { name: "Rejouer" }).click();
  await expect(host.getByRole("alert")).toContainText("Il faut entre 4 et 10 joueurs pour rejouer (actuellement 3)");
  await host.getByRole("button", { name: "Quitter la partie" }).click();
  await expect(host.getByTestId("home-create-button")).toBeVisible();
  expect(erreurs, erreurs.join("\n")).toEqual([]);
});

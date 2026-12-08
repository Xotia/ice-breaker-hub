import { expect, test } from "@playwright/test";
import { cutNetwork, openLobby, openPhone } from "./players";

const PSEUDOS = ["Ana", "Ben", "Chloe"];

test("Undercover : coupé 30 s, un joueur suit la partie et vote sans recharger", async ({
  browser,
}) => {
  const pages = await openLobby(browser, "undercover", PSEUDOS);
  const [host, guest, third] = pages;
  await host.getByLabel("Mode En Ligne").click();
  await expect(host.getByLabel("Mode En Ligne")).not.toBeChecked();
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await expect(guest.getByText(/Tour 1/)).toBeVisible();

  // Le passage au vote a lieu pendant la coupure.
  const cut = cutNetwork(guest, 30_000);
  await expect(guest.getByText("Connexion à la partie…")).toBeVisible();
  await host.getByRole("button", { name: "Passer au vote" }).click();
  await cut;

  await expect(guest.getByText("Qui est un infiltré ?")).toBeVisible();
  await expect(guest.getByText("Connexion à la partie…")).toBeHidden();
  await host.locator(".vote-option", { hasText: "Chloe" }).click();
  await guest.locator(".vote-option", { hasText: "Chloe" }).click();
  await third.locator(".vote-option", { hasText: "Ana" }).click();
  for (const page of pages) {
    await expect(page.getByText(/manche suivante/i)).toBeVisible();
  }
});

test("Spyfall : coupé 30 s, un joueur retrouve la phase en cours", async ({ browser }) => {
  const [host, guest] = await openLobby(browser, "spyfall", PSEUDOS);
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await expect(guest.getByText("En attente que l'hôte lance la discussion…")).toBeVisible();

  const cut = cutNetwork(guest, 30_000);
  await expect(guest.getByText("Connexion à la partie…")).toBeVisible();
  await host.getByRole("button", { name: "Démarrer la discussion" }).click();
  await cut;

  await expect(guest.getByText("En attente que l'hôte lance la discussion…")).toBeHidden();
  await expect(guest.getByRole("heading", { name: "Manche 1" })).toBeVisible();
  await expect(guest.getByText("Connexion à la partie…")).toBeHidden();
});

test("une partie disparue laisse une sortie vers l'accueil", async ({ browser }) => {
  const page = await openPhone(browser, "/undercover");
  await page.evaluate(() => {
    localStorage.setItem("playerId", "inconnu");
    localStorage.setItem("sessionId", "XXXXX");
  });
  await page.goto("/undercover/session/XXXXX/game");
  await page.getByRole("link", { name: "Revenir à l'accueil" }).click();
  await expect(page.getByRole("heading", { name: /Ice-Breaker/ })).toBeVisible();
});

import { expect, test } from "@playwright/test";

test("Time's Up : partie courte, 2 équipes, 3 manches jusqu'aux résultats", async ({ page }) => {
  // Horloge pilotée : le tour de 20 s s'écoule sans attendre.
  await page.clock.install();
  await page.goto("/times-up");

  await page.getByLabel("Nom de l'équipe 1").fill("Les Chats");
  await page.getByLabel("Nom de l'équipe 2").fill("Les Chiens");
  await page.getByRole("button", { name: "20 s" }).click();
  await page.getByRole("button", { name: "10 cartes" }).click();
  await page.getByRole("button", { name: "Commencer la partie" }).click();

  // Manche 1 : règle, puis passage du téléphone avec cartes masquées.
  await expect(page.getByRole("heading", { name: "Description libre" })).toBeVisible();
  await page.getByRole("button", { name: "C'est parti" }).click();
  await expect(
    page.getByRole("heading", { name: "Passe le téléphone à l'équipe Les Chats" }),
  ).toBeVisible();
  await expect(page.getByTestId("carte")).toHaveCount(0);

  // Tour 1 : une carte passée, une trouvée, puis le temps s'écoule.
  await page.getByRole("button", { name: "Prêt, lancer le tour" }).click();
  await expect(page.getByTestId("timer")).toHaveText("20 s");
  const premiere = await page.getByTestId("carte").innerText();
  expect(premiere.trim()).not.toBe("");
  await page.getByRole("button", { name: "Passer" }).click();
  await expect(page.getByTestId("carte")).not.toHaveText(premiere);
  await expect(page.getByText("10 cartes à faire deviner")).toBeVisible();
  await page.getByRole("button", { name: "Trouvé", exact: true }).click();
  await expect(page.getByText("9 cartes à faire deviner")).toBeVisible();
  await page.clock.fastForward(21_000);
  await expect(
    page.getByRole("heading", { name: "Passe le téléphone à l'équipe Les Chiens" }),
  ).toBeVisible();
  await expect(page.getByTestId("carte")).toHaveCount(0);
  await expect(page.locator(".score-chip", { hasText: "Les Chats : 1" })).toBeVisible();

  // Trois manches : la pile est vidée à chaque fois, la règle change.
  const regles = ["Un seul mot", "Mime"];
  for (let manche = 1; manche <= 3; manche++) {
    await page.getByRole("button", { name: "Prêt, lancer le tour" }).click();
    for (let i = 0; i < 10; i++) {
      const trouve = page.getByRole("button", { name: "Trouvé", exact: true });
      if (!(await trouve.isVisible())) break;
      await trouve.click();
    }
    await expect(page.getByRole("heading", { name: `Manche ${manche} terminée` })).toBeVisible();
    if (manche < 3) {
      await page.getByRole("button", { name: "Manche suivante" }).click();
      await expect(page.getByRole("heading", { name: regles[manche - 1] })).toBeVisible();
      await expect(page.getByText(`Manche ${manche + 1} sur 3`)).toBeVisible();
      await page.getByRole("button", { name: "C'est parti" }).click();
    } else {
      await page.getByRole("button", { name: "Voir les résultats" }).click();
    }
  }

  await expect(page.getByRole("heading", { name: "Résultats" })).toBeVisible();
  // 10 cartes x 3 manches : 30 points répartis entre les deux équipes.
  const lignes = await page.locator(".tu-scores li").allInnerTexts();
  expect(lignes).toHaveLength(2);
  const total = lignes.reduce((s, l) => s + Number(/: (\d+) pts/.exec(l)![1]), 0);
  expect(total).toBe(30);

  // Rejouer ramène à l'accueil, le retour au hub à la liste des jeux.
  await page.getByRole("button", { name: "Rejouer" }).click();
  await expect(page.getByRole("heading", { name: /Time's Up/ })).toBeVisible();
  await page.getByRole("button", { name: "← Retour aux jeux", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Ice-Breaker/ })).toBeVisible();
});

import { expect, test, type Page } from "@playwright/test";
import { QUESTIONS, type Question } from "../apps/frontend/src/games/famille-en-or/data/questions";

const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** Bouton d'une réponse, vu par l'animateur. */
const reponse = (page: Page, text: string) => page.locator(".feo-answer", { hasText: text });

async function questionAffichee(page: Page): Promise<Question> {
  const texte = await page.locator(".tp-question-text").innerText();
  return QUESTIONS.find((question) => question.text === texte)!;
}

/** Ni le DOM ni l'arbre d'accessibilité du tableau ne contiennent une réponse masquée. */
async function verifierSecret(
  page: Page,
  question: Question,
  revelees: number[] = [],
): Promise<void> {
  await expect(page.getByTestId("case")).toHaveCount(question.answers.length);
  await expect(page.locator(".feo-answer")).toHaveCount(0);
  const html = (await page.locator("body").innerHTML()).replaceAll(question.text, "");
  const arbre = (await page.locator("body").ariaSnapshot()).replaceAll(question.text, "");
  for (const [i, answer] of question.answers.entries()) {
    const slot = page.getByTestId("case").nth(i);
    if (revelees.includes(i)) {
      await expect(slot).toContainText(answer.text);
      await expect(slot).toContainText(String(answer.points));
    } else {
      expect(html).not.toContain(answer.text);
      expect(arbre).not.toContain(answer.text);
      await expect(slot).toHaveText(`${i + 1}Réponse masquée`);
    }
  }
}

/** Rien ne dépasse de l'écran, ni en largeur ni en hauteur. */
async function verifierCadrage(page: Page): Promise<void> {
  const depasse = await page.evaluate(() => ({
    largeur: document.documentElement.scrollWidth - window.innerWidth,
    hauteur: document.documentElement.scrollHeight - window.innerHeight,
  }));
  expect(depasse.largeur).toBeLessThanOrEqual(0);
  expect(depasse.hauteur).toBeLessThanOrEqual(0);
}

test("Une famille en or : trois fautes, vol, résultats, tableau sans secret", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Une famille en or/ }).click();
  await expect(page.getByLabel("Nombre de manches")).toHaveValue("5");
  await page.getByLabel("Nom de l'équipe 1").fill("Les Rouges");
  await page.getByLabel("Nom de l'équipe 2").fill("Les Bleus");
  await page.getByLabel("Nombre de manches").selectOption("1");
  await bouton(page, "Commencer la partie").click();

  const question = await questionAffichee(page);
  const [premiere, deuxieme] = question.answers;
  await expect(page.locator(".feo-answer")).toHaveCount(question.answers.length);
  await expect(reponse(page, premiere.text)).toBeDisabled();

  // Au début de la manche, le tableau ne montre ni réponse ni question.
  await bouton(page, "Montrer le tableau").click();
  await expect(page.getByText(question.text)).toHaveCount(0);
  await verifierSecret(page, question);
  await bouton(page, "Vue animateur").click();

  await bouton(page, "Main à Les Rouges").click();
  await reponse(page, premiere.text).press("Enter");
  await expect(page.getByTestId("cagnotte")).toContainText(String(premiere.points));

  // Erreur de doigt annulée.
  await bouton(page, "Réponse fausse : une faute").click();
  await expect(page.getByTestId("fautes")).toContainText("Fautes : 1 sur 3");
  await bouton(page, "Annuler la dernière action").click();
  await expect(page.getByTestId("fautes")).toContainText("Fautes : 0 sur 3");

  for (let i = 0; i < 3; i++) await bouton(page, "Réponse fausse : une faute").click();
  await expect(page.getByText("Vol : Les Bleus a une seule tentative.")).toBeVisible();
  await expect(page.getByTestId("equipe-1")).toContainText("tente le vol");

  await bouton(page, "Montrer le tableau").click();
  await expect(page.getByText(question.text)).toBeVisible();
  await expect(page.getByTestId("fautes")).toContainText("Fautes : 3 sur 3");
  await verifierSecret(page, question, [0]);
  await bouton(page, "Vue animateur").click();

  await reponse(page, deuxieme.text).click();
  const gain = premiere.points + deuxieme.points;
  await expect(page.getByText(`Les Bleus gagne ${gain} points.`)).toBeVisible();
  await expect(page.getByTestId("equipe-1")).toContainText(String(gain));
  await expect(page.getByTestId("equipe-0")).toContainText("0");

  await bouton(page, "Montrer le tableau").click();
  await verifierSecret(page, question, [0, 1]);
  await page.setViewportSize({ width: 812, height: 375 });
  await verifierCadrage(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await verifierCadrage(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await bouton(page, "Vue animateur").click();

  await bouton(page, "Révéler les réponses restantes").click();
  await expect(page.getByText("révélée sans points")).toHaveCount(question.answers.length - 2);
  await expect(page.getByTestId("equipe-1")).toContainText(String(gain));
  await bouton(page, "Voir les résultats").click();

  await expect(page.getByText("Les Bleus remporte la partie !")).toBeVisible();
  await expect(page.getByText(`Les Bleus : ${gain} points`)).toBeVisible();
  await bouton(page, "Rejouer").click();
  await expect(page.getByLabel("Nom de l'équipe 1")).toHaveValue("Les Rouges");
});

test("Une famille en or : fin de partie confirmée et égalité", async ({ page }) => {
  await page.goto("/famille-en-or");
  await bouton(page, "Commencer la partie").click();
  await expect(page.getByText("Manche 1 sur 5")).toBeVisible();
  await bouton(page, "Fin de la partie").click();
  await bouton(page, "Annuler").click();
  await expect(page.getByText("Manche 1 sur 5")).toBeVisible();
  await bouton(page, "Fin de la partie").click();
  await bouton(page, "Terminer").click();
  await expect(page.getByText("Égalité entre Équipe A et Équipe B !")).toBeVisible();
});

test("Une famille en or : chacun son tour, fautes par équipe et pas de vol", async ({ page }) => {
  await page.goto("/famille-en-or");
  await expect(bouton(page, "Règle de l'émission")).toHaveAttribute("aria-pressed", "true");
  await bouton(page, "Chacun son tour").click();
  await page.getByLabel("Nom de l'équipe 1").fill("Les Rouges");
  await page.getByLabel("Nom de l'équipe 2").fill("Les Bleus");
  await page.getByLabel("Nombre de manches").selectOption("1");
  await bouton(page, "Commencer la partie").click();

  const [premiere, deuxieme] = (await questionAffichee(page)).answers;
  const rouges = page.getByTestId("equipe-0");
  const bleus = page.getByTestId("equipe-1");
  await expect(page.getByTestId("cagnotte")).toHaveCount(0);
  await bouton(page, "Main à Les Rouges").click();
  await reponse(page, premiere.text).click();
  await expect(bleus).toContainText("a la main");
  await expect(rouges).toContainText(`Cette manche : ${premiere.points}`);

  const faute = () => bouton(page, "Réponse fausse : une faute").click();
  await faute(); // Bleus
  await expect(bleus).toContainText("Fautes : 1 sur 3");
  await expect(rouges).toContainText("a la main");
  await bouton(page, "Annuler la dernière action").click();
  await expect(bleus).toContainText("Fautes : 0 sur 3");
  await expect(bleus).toContainText("a la main");

  // Les Bleus sortent : les Rouges gardent la main.
  for (let i = 0; i < 5; i++) await faute();
  await expect(bleus).toContainText("ne joue plus");
  await expect(rouges).toContainText("Fautes : 2 sur 3");
  await reponse(page, deuxieme.text).click();
  await expect(rouges).toContainText("a la main");

  await bouton(page, "Montrer le tableau").click();
  await expect(bleus).toContainText("Fautes : 3 sur 3");
  await expect(rouges).toContainText("Fautes : 2 sur 3");
  for (const [width, height] of [
    [812, 375],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await verifierCadrage(page);
  }
  // En portrait, le tableau peut défiler, mais rien ne dépasse en largeur.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 375, height: 812 });
  await bouton(page, "Vue animateur").click();

  await bouton(page, "Fin de la partie").click();
  await expect(
    page.getByText("Les points d'une manche non terminée ne sont pas comptés."),
  ).toBeVisible();
  await bouton(page, "Annuler").click();

  await faute();
  const gain = premiere.points + deuxieme.points;
  await expect(
    page.getByText(`Les Rouges marque ${gain} points, Les Bleus marque 0 point.`),
  ).toBeVisible();
  await expect(rouges.locator("strong")).toHaveText(String(gain));
  await bouton(page, "Voir les résultats").click();
  await expect(page.getByText("Les Rouges remporte la partie !")).toBeVisible();
});

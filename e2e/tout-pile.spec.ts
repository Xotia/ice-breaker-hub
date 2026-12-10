import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

interface RawQuestion {
  id: string;
  text?: string;
  sujet?: string;
  answer: number;
  exact?: boolean;
  source?: string;
}

const QUESTIONS: RawQuestion[] = JSON.parse(
  readFileSync("apps/frontend/src/games/tout-pile/data/questions.json", "utf-8"),
);

test("Tout Pile : au moins 60 questions, toutes sourcées", () => {
  expect(QUESTIONS.length).toBeGreaterThanOrEqual(60);
  expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  for (const q of QUESTIONS) {
    expect(q.text ?? q.sujet, q.id).toBeTruthy();
    expect(Number.isFinite(q.answer), q.id).toBe(true);
    expect(typeof q.exact, q.id).toBe("boolean");
    expect(q.source, q.id).toMatch(/^https:\/\//);
  }
});

test("Tout Pile : partie complète jusqu'aux résultats", async ({ page }) => {
  await page.goto("/tout-pile");
  await page.getByRole("button", { name: "Commencer la partie" }).click();

  for (let tour = 1; tour <= 2; tour++) {
    // La marge du « pile » est annoncée avec la question.
    await expect(page.locator(".tp-precision")).toHaveText(
      /^(Réponse exacte|À 5 % près)$/,
    );
    await page.getByPlaceholder("Nombre").fill("100");
    await page.getByRole("button", { name: "Valider" }).click();
    await page.getByRole("button", { name: "+ Plus" }).click();
    await expect(page.getByText(/^Vraie réponse/)).toBeVisible();
    await expect(page.getByRole("link", { name: "🔗 Source" })).toBeVisible();
    if (tour === 1) {
      await page.getByRole("button", { name: "Question suivante" }).click();
    }
  }
  await page.getByRole("button", { name: "Terminer la partie" }).click();
  await expect(page.getByRole("heading", { name: "Résultats" })).toBeVisible();
});

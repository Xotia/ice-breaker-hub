import { expect, test } from "@playwright/test";
import { openPhone } from "./players";

test("une seule adresse sert la santé, l'accueil et les pages internes", async ({
  page,
  request,
}) => {
  const health = await request.get("/health");
  expect(await health.json()).toEqual({ status: "ok" });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Ice-Breaker/ })).toBeVisible();
  await page.goto("/undercover");
  await expect(page.getByRole("button", { name: "Créer une partie" })).toBeVisible();

  expect((await request.get("/sessions/XXXXX")).status()).toBe(404);
  expect((await request.get("/assets/absent.js")).status()).toBe(404);
});

test("Faux-Culte : créer et rejoindre depuis un téléphone", async ({ browser }) => {
  const host = await openPhone(browser, "/fauxculte");
  await host.getByPlaceholder(/Cinéphile/).fill("Ana");
  await host.getByRole("button", { name: /Créer une session/ }).click();
  const code = await host.locator(".session-code").innerText();

  const guest = await openPhone(browser, `/fauxculte?code=${code}`);
  await guest.getByPlaceholder(/Cinéphile/).fill("Ben");
  await guest.getByRole("button", { name: "✅ Rejoindre" }).click();
  await expect(host.getByText("Joueurs connectés (2)")).toBeVisible();

  await host.getByRole("button", { name: /Démarrer la partie/ }).click();
  await host.getByRole("button", { name: /Révéler la carte/ }).click();
  await expect(guest.locator(".critique-text")).toBeVisible();
});

test("le code se copie en http, et un échec se voit", async ({ browser }) => {
  const host = await openPhone(browser, "/undercover");
  // 127.0.0.1 est un contexte sûr : on retire l'API absente en http sur le Wi-Fi.
  await host.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await host.getByLabel("Votre pseudo").fill("Ana");
  await host.getByRole("button", { name: "Créer une partie" }).click();
  const code = await host.locator(".session-code").innerText();

  await host.evaluate(() =>
    document.addEventListener("copy", () => {
      document.title = String((document.activeElement as HTMLTextAreaElement).value);
    }),
  );
  await host.getByRole("button", { name: "Copier" }).click();
  await expect(host.getByRole("button", { name: "✓ Copié !" })).toBeVisible();
  expect(await host.title()).toBe(code);

  await host.evaluate(() => (document.execCommand = () => false));
  await host.getByRole("button", { name: /Copi/ }).click();
  await expect(host.getByText("Copie impossible")).toBeVisible();
});

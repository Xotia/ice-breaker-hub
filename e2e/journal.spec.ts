import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { io } from "socket.io-client";
import { JOURNAL_DIR } from "../playwright.config";
import { openPhone, test } from "./players";

// Le journal du serveur de test est lu sur disque (`JOURNAL_DIR`). Les fichiers
// s'accumulent d'un lancement à l'autre : chaque test cherche son propre repère.

const PUBLIC = "http://127.0.0.1:3101";
const KEY = "cle-des-tests-e2e-0123456789abcdef";
const ROUTE = "/journal/navigateur";

const lignes = () =>
  readdirSync(JOURNAL_DIR)
    .flatMap((nom) => readFileSync(join(JOURNAL_DIR, nom), "utf8").split("\n"))
    .filter(Boolean);

// Court : au-delà de 24 caractères, un mot passe pour un jeton et il est masqué.
const repere = () => `r${Math.random().toString(36).slice(2, 7)}`;

/** La ligne qui porte le repère, une fois écrite. */
async function ligne(motif: string): Promise<string> {
  await expect.poll(() => lignes().filter((l) => l.includes(motif)).length).toBeGreaterThan(0);
  return lignes().find((l) => l.includes(motif))!;
}

/** Chaque téléphone a son adresse : sinon tous partagent le quota de 127.0.0.1. */
const telephone = () => ({ extraHTTPHeaders: { "X-Forwarded-For": repere() } });

const rapport = (message: string) =>
  JSON.stringify({ type: "error", jeu: "hub", chemin: "/", message, pile: "", navigateur: "test" });

test("Journal : les erreurs du navigateur arrivent sans query ni fragment, une fois chacune", async ({
  browser,
}) => {
  const marque = repere();
  for (const [chemin, jeu] of [
    ["/spyfall", "spyfall"],
    ["/when-i-dream/", "when-i-dream"],
  ]) {
    const page = await openPhone(browser, `${chemin}?code=ZZZZZ#secretdufragment`, telephone());
    const envois: string[] = [];
    page.on("request", (req) => {
      if (req.url().endsWith(ROUTE)) envois.push(req.postData() ?? "");
    });
    const motif = `${marque}_${jeu.slice(0, 4)}`;
    await page.evaluate((nom) => {
      const erreur = new TypeError(nom);
      for (let i = 0; i < 3; i++) setTimeout(() => { throw erreur; });
      setTimeout(() => void Promise.reject(new RangeError(`${nom}_rejet "Secretine"`)));
      setTimeout(() => void Promise.reject("Pingouin"));
      // Après les rejets, que le navigateur signale avec un temps de retard.
      for (let i = 0; i < 20; i++) setTimeout(() => { throw new Error(`${nom}_${i}`); }, 300);
    }, motif);

    const erreur = await ligne(`TypeError: ${motif}`);
    expect(erreur).toContain(`navigateur ${jeu} - error`);
    expect(erreur).toContain(`chemin=${chemin} `);
    expect(await ligne(`${motif}_rejet`)).toContain("rejet");
    // Limite par page : cinq envois, doublons écartés.
    await page.waitForTimeout(500);
    expect(envois).toHaveLength(5);
    expect(envois.join()).not.toMatch(/ZZZZZ|secretdufragment|Pingouin/);
  }
  const miennes = lignes().filter((l) => l.includes(marque));
  expect(miennes.join()).not.toMatch(/ZZZZZ|secretdufragment|Secretine|127\.0\.0\.1/);
  expect(miennes.filter((l) => l.includes(`TypeError: ${marque}_spyf `))).toHaveLength(1);
});

/** Fait lever le rendu : la lecture de `?code=` de l'écran d'accueil échoue. */
async function casserLeRendu(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const lire = URLSearchParams.prototype.get;
    URLSearchParams.prototype.get = function (nom: string) {
      if (nom === "code" && sessionStorage.getItem("casse")) throw new TypeError("rendu casse");
      return lire.call(this, nom);
    };
  });
  await page.evaluate(() => sessionStorage.setItem("casse", "1"));
  await page.reload();
}

test("Journal : une erreur de rendu affiche « Recharger » au lieu d'une page blanche", async ({
  browser,
}) => {
  for (const [chemin, jeu] of [
    ["/spyfall", "spyfall"],
    ["/when-i-dream/", "when-i-dream"],
  ]) {
    const page = await openPhone(browser, `${chemin}?code=ABCDE`, telephone());
    const debut = lignes().filter((l) => l.includes(`navigateur ${jeu} - rendu`)).length;
    await casserLeRendu(page);
    await expect(page.getByTestId("error-screen")).toBeVisible();
    await expect
      .poll(() => lignes().filter((l) => l.includes(`navigateur ${jeu} - rendu`)).length)
      .toBeGreaterThan(debut);

    await page.evaluate(() => sessionStorage.removeItem("casse"));
    await page.getByRole("button", { name: "Recharger" }).click();
    await expect(page.getByTestId("error-screen")).toHaveCount(0);
    await expect(page.locator("#root")).not.toBeEmpty();
  }
});

test("Journal : sur le port public, refus sans session, accepté avec", async ({ request }) => {
  const marque = repere();
  const sans = await request.post(`${PUBLIC}${ROUTE}`, { data: rapport(`${marque}_sans`) });
  expect(sans.status()).toBe(401);
  const entree = await request.post(`${PUBLIC}/portail/cle`, { data: KEY });
  const cookie = entree.headers()["set-cookie"]!.split(";")[0]!;
  const avec = await request.post(`${PUBLIC}${ROUTE}`, {
    data: rapport(`${marque}_avec`),
    headers: { Cookie: cookie, "Content-Type": "text/plain", "X-Forwarded-For": marque },
  });
  expect(avec.status()).toBe(204);
  expect(await ligne(`${marque}_avec`)).not.toContain("ice_breaker_acces");
  expect(lignes().join()).not.toContain(`${marque}_sans`);
});

test("Journal : corps trop gros, rafale et fausse ligne", async ({ request }) => {
  const marque = repere();
  // Une adresse à part : la rafale n'épuise pas le quota des autres tests.
  const envoyer = (data: string, type = "text/plain") =>
    request.post(ROUTE, {
      data: Buffer.from(data),
      headers: { "Content-Type": type, "X-Forwarded-For": marque },
    });

  const gros = rapport(`${marque}_gros ${"x".repeat(200_000)}`);
  for (const type of ["text/plain", "application/json"]) {
    expect((await envoyer(gros, type)).status(), type).toBe(413);
  }
  const faux = await envoyer(rapport(`${marque}_faux\n2026-12-24T00:00:00.000Z erreur hub`));
  expect(faux.status()).toBe(204);
  expect(await ligne(`${marque}_faux`)).toContain("_faux 2026-12-24T00:00:00.000Z erreur hub");

  const statuts = [];
  for (let i = 0; i < 15; i++) statuts.push((await envoyer(rapport(`${marque}_rafale${i}`))).status());
  expect(statuts.filter((s) => s === 204)).toHaveLength(9);
  expect(statuts.at(-1)).toBe(429);
  expect(lignes().join()).not.toContain(`${marque}_gros`);
  expect((await request.get("/health")).status()).toBe(200);
});

test("Journal : une panne d'une route HTTP, sans la requête SQL ni le pseudo", async ({ request }) => {
  // Aucune partie ne porte ce code : la clé étrangère fait échouer l'insertion, et
  // l'erreur de TypeORM porte le pseudo en paramètre.
  const id = repere().toUpperCase();
  const reponse = await request.post(`/sessions/${id}/players`, {
    data: { pseudo: "Secretine", avatar: "🦊" },
  });
  expect(reponse.status()).toBe(500);
  const panne = await ligne(`erreur hub ${id} POST`);
  expect(panne).toContain("QueryFailedError");
  expect(panne).not.toMatch(/Secretine|INSERT/);
});

test("Journal : une panne d'un gestionnaire de jeu et un refus, sans pseudo", async ({
  request,
  baseURL,
}) => {
  const { id: sessionId } = (await (
    await request.post("/sessions", { data: { game: "spyfall" } })
  ).json()) as { id: string };
  const { id: playerId } = (await (
    await request.post(`/sessions/${sessionId}/players`, { data: { pseudo: "Secretine", avatar: "🦊" } })
  ).json()) as { id: string };

  const socket = io(`${baseURL}/spyfall`, { transports: ["websocket"] });
  try {
    socket.emit("join-session", { sessionId, playerId });
    await ligne(`info spyfall ${sessionId} connexion`);
    // Événement sans contenu : le gestionnaire lève une TypeError.
    socket.emit("bonus-guess");
    const panne = await ligne(`erreur spyfall ${sessionId} bonus-guess`);
    expect(panne).toContain(playerId.slice(0, 8));
    expect(panne).toMatch(/TypeError: .* \| at .*spyfall/);
    socket.emit("set-config", { rule: "Pingouin" });
    const refus = await ligne(`refus spyfall ${sessionId} set-config`);
    expect(refus).toMatch(/Règle non proposée$/);
  } finally {
    socket.disconnect();
  }
  expect(lignes().filter((l) => l.includes(sessionId)).join()).not.toContain("Secretine");
});

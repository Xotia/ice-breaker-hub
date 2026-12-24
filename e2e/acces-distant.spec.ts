import { request } from "node:http";
import { expect, type Browser, type Page } from "@playwright/test";
import { QRCodeSVG } from "qrcode.react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { openPhone, passerAuVote, test } from "./players";

// Le même serveur que le reste de la suite : port local 3100, port public 3101
// (voir playwright.config.ts). Chromium accepte le cookie `Secure` en http sur
// 127.0.0.1 ; les parties ci-dessous le prouvent.

const PUBLIC = "http://127.0.0.1:3101";
const LOCAL = "http://127.0.0.1:3100";
const KEY = "cle-des-tests-e2e-0123456789abcdef";
const POLLING = ["/socket.io/", "/when-i-dream/socket.io/"];

function upgradeStatus(base: string, path: string, cookie = ""): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(`${base}${path}?EIO=4&transport=websocket`, {
      agent: false,
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        Cookie: cookie,
      },
    });
    req.on("upgrade", (res, socket) => {
      socket.destroy();
      resolve(res.statusCode ?? 0);
    });
    req.on("response", (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
}

test("Port public sans clé : tout est refusé, sauf /health ; le port local ne change pas", async ({
  request: api,
}) => {
  const html = await (await api.get(`${LOCAL}/`)).text();
  const asset = /\/assets\/[^"]+\.js/.exec(html)![0];
  const gets = [
    "/",
    "/spyfall?code=ABCDE",
    "/when-i-dream/",
    "/when-i-dream/icon-192.png",
    "/favicon.svg",
    asset,
    "/api/spyfall/locations",
    "/cards",
    ...POLLING.map((path) => `${path}?EIO=4&transport=polling`),
  ];
  for (const path of gets) {
    expect((await api.get(`${LOCAL}${path}`)).status(), `local ${path}`).toBe(200);
    expect((await api.get(`${PUBLIC}${path}`)).status(), `public ${path}`).toBe(401);
  }
  expect((await api.post(`${PUBLIC}/sessions`)).status()).toBe(401);
  expect((await api.post(`${LOCAL}/sessions`)).status()).toBe(201);
  for (const path of POLLING) {
    expect(await upgradeStatus(PUBLIC, path), path).toBe(401);
    expect(await upgradeStatus(LOCAL, path), path).toBe(101);
  }
  expect((await api.get(`${PUBLIC}/health`)).status()).toBe(200);
});

test("Port public avec la clé : websockets ouverts, sauf routes Faux-Culte", async ({
  request: api,
}) => {
  const wrong = await api.post(`${PUBLIC}/portail/cle`, { data: "mauvaise" });
  expect(wrong.status()).toBe(401);
  const good = await api.post(`${PUBLIC}/portail/cle`, { data: KEY });
  expect(good.status()).toBe(204);
  const cookie = good.headers()["set-cookie"].split(";")[0];
  const headers = { Cookie: cookie };
  for (const path of POLLING) {
    expect(await upgradeStatus(PUBLIC, path, cookie), path).toBe(101);
    const polling = await api.get(`${PUBLIC}${path}?EIO=4&transport=polling`, { headers });
    expect(polling.status(), path).toBe(200);
  }
  expect((await api.get(`${PUBLIC}/cards`, { headers })).status()).toBe(404);
});

/** Suit le lien d'accès : la clé disparaît de l'adresse, le chemin reste. */
async function entrer(browser: Browser, path: string): Promise<Page> {
  const page = await openPhone(browser, `${path}#cle=${KEY}`, { baseURL: PUBLIC });
  await expect(page).toHaveURL(`${PUBLIC}${path}`);
  return page;
}

test("Portail : sans clé ou avec une mauvaise clé, un message et pas d'appli", async ({ browser }) => {
  const page = await openPhone(browser, "/spyfall", { baseURL: PUBLIC });
  await expect(page.getByRole("status")).toContainText("Ouvrez le lien d'accès");
  expect(await page.content()).not.toContain(KEY);
  expect((await page.request.get(`${PUBLIC}/portail/cle`)).status()).toBe(401);
  await page.goto(`${PUBLIC}/spyfall#cle=mauvaise`);
  await expect(page.getByRole("status")).toContainText("n'est plus valable");
  await expect(page.locator("#root")).toHaveCount(0);
});

test("Spyfall à travers le portail, invitation suivie comprise", async ({ browser }) => {
  const host = await entrer(browser, "/spyfall");
  await host.getByLabel("Votre pseudo").fill("Ana");
  await host.getByRole("button", { name: "Créer une partie" }).click();
  const code = await host.locator(".session-code").innerText();
  const pages = [host];
  for (const pseudo of ["Ben", "Chloe"]) {
    const page = await entrer(browser, `/spyfall?code=${code}`);
    await page.getByLabel("Votre pseudo").fill(pseudo);
    await page.getByRole("button", { name: "Rejoindre", exact: true }).click();
    pages.push(page);
  }
  await expect(host.getByText("Joueurs (3)")).toBeVisible();
  await host.getByRole("button", { name: "Lancer la partie" }).click();
  await host.getByRole("button", { name: "Démarrer la discussion" }).click();
  await passerAuVote(host);
  for (const page of pages) {
    await expect(page.getByText("Qui est l'imposteur ?")).toBeVisible();
  }
  // La session tient au rechargement, sans la clé.
  await pages[1].reload();
  await expect(pages[1].getByText("Qui est l'imposteur ?")).toBeVisible();
});

test("When I Dream à travers le portail, en websocket", async ({ browser }) => {
  const host = await entrer(browser, "/when-i-dream/");
  const websockets: string[] = [];
  host.on("websocket", (ws) => websockets.push(ws.url()));
  await host.reload();
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const code = (await host.getByTestId("lobby-code").textContent())?.trim() ?? "";
  const pages = [host];
  for (const pseudo of ["Ben", "Chloe", "Dan"]) {
    const page = await entrer(browser, `/when-i-dream/?code=${code}`);
    await page.getByTestId("home-name-input").fill(pseudo);
    await page.getByTestId("home-join-button").click();
    await expect(page.getByTestId("lobby-code")).toHaveText(code);
    pages.push(page);
  }
  await host.getByTestId("lobby-start-button").click();
  for (const page of pages) {
    await page.getByTestId("role-ready-button").click();
  }
  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  expect(websockets.join()).toContain("/when-i-dream/socket.io/");
});

// Invitations. `127.0.0.2` et non `127.0.0.1` : pour l'appli c'est une adresse
// de réseau (QR code affiché), et Chromium y accepte aussi le cookie `Secure`.
const PUBLIC_RESEAU = "http://127.0.0.2:3101";
const LOCAL_RESEAU = "http://127.0.0.2:3100";

/** « Copier le lien », puis lecture de ce qui est parti au presse-papiers. */
async function copierLien(page: Page): Promise<string> {
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    document.addEventListener("copy", () => {
      document.body.dataset.copie = (document.activeElement as HTMLTextAreaElement).value;
    });
  });
  await page.getByRole("button", { name: "Copier le lien" }).click();
  await expect(page.getByRole("button", { name: "✓ Lien copié !" })).toBeVisible();
  return (await page.locator("body").getAttribute("data-copie"))!;
}

/** Le QR affiché encode exactement ce texte (même composant, mêmes réglages). */
async function verifierQr(page: Page, selecteur: string, valeur: string): Promise<void> {
  const attendu = renderToStaticMarkup(
    createElement(QRCodeSVG, { value: valeur, size: 168, marginSize: 3 }),
  );
  const traces = [...attendu.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  const affiches = await page.locator(`${selecteur} path`).evaluateAll((paths) =>
    paths.map((path) => path.getAttribute("d")),
  );
  expect(affiches).toEqual(traces);
}

/** Aucune trace de la clé dans ce qui s'affiche, les attributs lus ou le stockage. */
async function verifierCleDiscrete(page: Page): Promise<void> {
  expect(page.url()).not.toContain("cle=");
  expect(await page.locator("body").innerText()).not.toContain(KEY);
  expect((await page.locator("svg title").allTextContents()).join()).not.toContain(KEY);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(KEY);
}

for (const [nom, jeu, compteur] of [
  ["Spyfall", "spyfall", "Joueurs"],
  ["Undercover", "undercover", "Joueurs"],
  ["Rank King", "rank-king", "Joueurs"],
  ["Blind Test", "blind-test", "Présents"],
  ["Devine tête", "devine-tete", "Joueurs"],
]) {
  test(`Invitation de ${nom} : un téléphone neuf entre et rejoint par le seul lien`, async ({
    browser,
  }) => {
    const host = await openPhone(browser, `/${jeu}#cle=${KEY}`, { baseURL: PUBLIC_RESEAU });
    await host.getByLabel("Votre pseudo").fill("Ana");
    await host.getByRole("button", { name: "Créer une partie" }).click();
    const code = await host.locator(".session-code").innerText();
    await expect(host.getByText("où que vous soyez")).toBeVisible();
    await verifierCleDiscrete(host);

    const lien = await copierLien(host);
    expect(lien).toBe(`${PUBLIC_RESEAU}/${jeu}?code=${code}#cle=${encodeURIComponent(KEY)}`);
    await verifierQr(host, ".invite-qr", lien);

    // Contexte neuf : ni cookie ni stockage, comme un téléphone jamais venu.
    const invite = await openPhone(browser, lien);
    await expect(invite).toHaveURL(`${PUBLIC_RESEAU}/${jeu}?code=${code}`);
    await invite.getByLabel("Votre pseudo").fill("Ben");
    await invite.getByRole("button", { name: "Rejoindre", exact: true }).click();
    await expect(host.getByText(`${compteur} (2)`)).toBeVisible();

    // Déjà connecté : le portail ne passe plus, la clé part quand même de l'adresse.
    await invite.goto(lien);
    await expect(invite).toHaveURL(`${PUBLIC_RESEAU}/${jeu}?code=${code}`);
    await invite.goto(`${PUBLIC_RESEAU}/#cle=${KEY}`);
    await expect(invite).toHaveURL(`${PUBLIC_RESEAU}/`);
  });
}

test("Invitation de When I Dream : un téléphone neuf entre et rejoint par le seul lien", async ({
  browser,
}) => {
  const host = await openPhone(browser, `/when-i-dream/#cle=${KEY}`, { baseURL: PUBLIC_RESEAU });
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const code = (await host.getByTestId("lobby-code").textContent())?.trim() ?? "";
  const lien = await copierLien(host);
  expect(lien).toBe(`${PUBLIC_RESEAU}/when-i-dream/?code=${code}#cle=${encodeURIComponent(KEY)}`);
  await verifierQr(host, ".invite__qr", lien);
  await verifierCleDiscrete(host);

  const invite = await openPhone(browser, lien);
  await expect(invite).toHaveURL(`${PUBLIC_RESEAU}/when-i-dream/?code=${code}`);
  await expect(invite.getByTestId("home-join-code-input")).toHaveValue(code);
  await invite.getByTestId("home-name-input").fill("Ben");
  await invite.getByTestId("home-join-button").click();
  await expect(host.getByTestId("lobby-player")).toHaveCount(2);

  await invite.goto(lien);
  await expect(invite).toHaveURL(`${PUBLIC_RESEAU}/when-i-dream/?code=${code}`);
});

test("Sur le Wi-Fi, les liens d'invitation restent ceux d'avant", async ({ browser }) => {
  const host = await openPhone(browser, "/spyfall", { baseURL: LOCAL_RESEAU });
  await host.getByLabel("Votre pseudo").fill("Ana");
  await host.getByRole("button", { name: "Créer une partie" }).click();
  const code = await host.locator(".session-code").innerText();
  await expect(host.getByText("sur le même Wi-Fi")).toBeVisible();
  const lien = await copierLien(host);
  expect(lien).toBe(`${LOCAL_RESEAU}/spyfall?code=${code}`);
  await verifierQr(host, ".invite-qr", lien);

  await host.goto(`${LOCAL_RESEAU}/when-i-dream/`);
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const salon = (await host.getByTestId("lobby-code").textContent())?.trim() ?? "";
  expect(await copierLien(host)).toBe(`${LOCAL_RESEAU}/when-i-dream/?code=${salon}`);
});

import { expect, test, type Page } from "@playwright/test";

// Téléphone en paysage, posé devant le joueur qui devine.
test.use({ viewport: { width: 812, height: 375 } });

const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** La carte tient entière à l'écran, en gros caractères. */
async function verifierCarte(page: Page): Promise<void> {
  const carte = page.getByTestId("carte");
  const mesure = await carte.evaluate((el) => {
    const box = el.parentElement!;
    return {
      police: parseFloat(getComputedStyle(el).fontSize),
      deborde: el.scrollWidth > el.clientWidth || el.offsetHeight > box.clientHeight,
    };
  });
  expect(mesure.deborde, await carte.innerText()).toBe(false);
  expect(mesure.police, await carte.innerText()).toBeGreaterThanOrEqual(48);
}

async function lancerTour(page: Page): Promise<void> {
  await bouton(page, "Je suis prêt").click();
  await expect(page.getByText("Pose le téléphone devant toi, écran vers les autres")).toBeVisible();
  await expect(page.getByTestId("carte")).toHaveCount(0);
  await page.clock.runFor(3_500);
  await expect(page.getByTestId("carte")).toBeVisible();
}

test("Qui suis-je ? : partie à 2 en paysage jusqu'à l'égalité", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await page.getByRole("button", { name: /Qui suis-je/ }).click();

  await expect(page.getByLabel(/Personnes célèbres/)).toBeChecked();
  await expect(page.getByLabel(/Personnages/)).toBeChecked();
  await expect(page.getByLabel(/Lieux/)).not.toBeChecked();
  await expect(page.getByText(/^56 cartes/)).toBeVisible();
  await page.getByLabel("Nom du joueur 1").fill("Ana");
  await page.getByLabel("Nom du joueur 2").fill("Bob");
  await bouton(page, "30 s").click();
  await bouton(page, "Commencer la partie").click();

  await expect(page.getByRole("heading", { name: "Au tour de Ana" })).toBeVisible();
  await expect(page.getByText("Tourne le téléphone")).toBeHidden();
  await lancerTour(page);
  await verifierCarte(page);

  for (const nom of ["Passé", "Trouvé"]) {
    const zone = (await bouton(page, nom).boundingBox())!;
    expect(zone.height).toBeGreaterThanOrEqual(100);
    expect(zone.width).toBeGreaterThanOrEqual(350);
    expect(zone.y + zone.height).toBeLessThanOrEqual(375);
  }

  const premiere = await page.getByTestId("carte").innerText();
  await bouton(page, "Passé").click();
  await expect(page.getByTestId("carte")).not.toHaveText(premiere);
  // Au clavier.
  await bouton(page, "Trouvé").press("Enter");
  await expect(page.getByText("Trouvés : 1")).toBeVisible();

  // Le temps passe d'un coup, comme après un téléphone verrouillé.
  await page.clock.fastForward(60_000);
  await expect(page.getByRole("heading", { name: "Temps écoulé !" })).toBeVisible();
  await expect(page.getByText("Ana : 1 mot trouvé")).toBeVisible();
  await expect(page.locator(".tu-scores li")).toHaveCount(3);
  await bouton(page, "Joueur suivant").click();

  await expect(page.getByRole("heading", { name: "Au tour de Bob" })).toBeVisible();
  await lancerTour(page);
  await bouton(page, "Trouvé").click();
  // Le minuteur suit l'horloge après un saut en cours de tour.
  await page.clock.fastForward(20_000);
  await expect(page.getByTestId("timer")).toHaveText(/^(9|10) s$/);
  await page.clock.runFor(11_000);
  await bouton(page, "Voir les résultats").click();

  await expect(page.getByText("Égalité entre Ana et Bob !")).toBeVisible();
  await bouton(page, "Rejouer").click();
  await expect(page.getByRole("heading", { name: "Qui suis-je ?" })).toBeVisible();
});

test("Qui suis-je ? : longues expressions lisibles et paquet épuisé", async ({ page }) => {
  await page.clock.install();
  await page.goto("/qui-suis-je");
  await page.getByLabel(/Personnes célèbres/).uncheck();
  await page.getByLabel(/Personnages/).uncheck();
  await expect(bouton(page, "Commencer la partie")).toBeDisabled();
  // La catégorie des titres les plus longs, jouée en entier.
  await page.getByLabel(/Films et séries/).check();
  await bouton(page, "90 s").click();
  await bouton(page, "Commencer la partie").click();
  await lancerTour(page);

  const vues = new Set<string>();
  for (let i = 0; i < 29; i++) {
    await verifierCarte(page);
    vues.add(await page.getByTestId("carte").innerText());
    await bouton(page, "Passé").click();
  }
  expect(vues.size).toBe(29);
  await expect(page.getByRole("heading", { name: "Paquet épuisé !" })).toBeVisible();
  await bouton(page, "Voir les résultats").click();
  await expect(page.getByText("Paquet épuisé : 1 tour joué sur 2.")).toBeVisible();
});

test("Qui suis-je ? : en portrait, invitation à tourner sans blocage", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.install();
  await page.goto("/qui-suis-je");
  await bouton(page, "Commencer la partie").click();
  await expect(page.getByText("Tourne le téléphone en paysage.")).toBeVisible();
  await lancerTour(page);
  await expect(page.getByText("Tourne le téléphone en paysage.")).toBeVisible();
  await verifierCarte(page);
  await bouton(page, "Trouvé").click();
  await expect(page.getByText("Trouvés : 1")).toBeVisible();

  // Rotation en cours de tour : l'invitation disparaît, la carte se réajuste.
  await page.setViewportSize({ width: 812, height: 375 });
  await expect(page.getByText("Tourne le téléphone en paysage.")).toBeHidden();
  await verifierCarte(page);
});

/** Remplace AudioContext par un faux qui enregistre chaque note jouée. */
async function espionnerSons(page: Page): Promise<() => Promise<Son[]>> {
  await page.addInitScript(() => {
    const sons: Son[] = [];
    (window as unknown as { __sons: Son[] }).__sons = sons;
    class FauxAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createGain() {
        const gain = {
          initial: 0,
          setValueAtTime(v: number) {
            gain.initial = v;
          },
          exponentialRampToValueAtTime() {},
        };
        return { gain, connect() {} };
      }
      createOscillator() {
        const osc = {
          frequency: { value: 0 },
          amp: null as null | { gain: { initial: number } },
          connect(node: { gain?: { initial: number } }) {
            if (node.gain) osc.amp = node as { gain: { initial: number } };
          },
          start() {},
          stop(t: number) {
            sons.push({
              freq: osc.frequency.value,
              gain: osc.amp?.gain.initial ?? 0,
              duree: t,
            });
          },
        };
        return osc;
      }
    }
    Object.defineProperty(window, "AudioContext", { value: FauxAudioContext });
  });
  return () => page.evaluate(() => (window as unknown as { __sons: Son[] }).__sons.slice());
}

interface Son {
  freq: number;
  gain: number;
  duree: number;
}

const tics = (sons: Son[]) => sons.filter((s) => s.duree < 0.1);
const dings = (sons: Son[]) => sons.filter((s) => s.duree >= 1);

test("Qui suis-je ? : un tic par seconde, plus aigu en fin de tour, un seul ding", async ({
  page,
}) => {
  const lireSons = await espionnerSons(page);
  await page.clock.install();
  await page.goto("/qui-suis-je");
  await bouton(page, "30 s").click();
  await bouton(page, "Commencer la partie").click();
  expect(await lireSons()).toHaveLength(0);
  await lancerTour(page);

  // Le tic de début de tour, puis un par seconde (30 s restantes, puis 29, 28...).
  expect(tics(await lireSons())).toHaveLength(1);
  const normal = tics(await lireSons())[0];
  for (let k = 1; k <= 19; k++) {
    await page.clock.runFor(1_000);
    expect(tics(await lireSons()), `${k} s écoulée(s)`).toHaveLength(1 + k);
  }
  // 11 s restantes : encore normal ; 10 s restantes : plus aigu et plus fort.
  await expect(page.getByTestId("timer")).toHaveText("11 s");
  expect(tics(await lireSons()).at(-1)).toEqual(normal);
  await page.clock.runFor(1_000);
  await expect(page.getByTestId("timer")).toHaveText("10 s");
  const urgent = tics(await lireSons()).at(-1)!;
  expect(urgent.freq).toBeGreaterThan(normal.freq);
  expect(urgent.gain).toBeGreaterThan(normal.gain);
  expect(dings(await lireSons())).toHaveLength(0);

  // Temps écoulé, d'un coup : pas de rafale de tics, un seul ding.
  const avant = tics(await lireSons()).length;
  await page.clock.fastForward(60_000);
  await expect(page.getByRole("heading", { name: "Temps écoulé !" })).toBeVisible();
  await page.clock.runFor(3_000);
  const apres = await lireSons();
  expect(tics(apres)).toHaveLength(avant);
  const cloche = dings(apres);
  expect(cloche).toHaveLength(1);
  expect(cloche[0].duree).toBeGreaterThanOrEqual(1);
  expect(cloche[0].duree).toBeLessThanOrEqual(1.5);
});

test("Qui suis-je ? : aucun ding quand le paquet est épuisé", async ({ page }) => {
  const lireSons = await espionnerSons(page);
  await page.clock.install();
  await page.goto("/qui-suis-je");
  await page.getByLabel(/Personnes célèbres/).uncheck();
  await page.getByLabel(/Personnages/).uncheck();
  await page.getByLabel(/Films et séries/).check();
  await bouton(page, "90 s").click();
  await bouton(page, "Commencer la partie").click();
  await lancerTour(page);
  for (let i = 0; i < 29; i++) await bouton(page, "Passé").click();
  await expect(page.getByRole("heading", { name: "Paquet épuisé !" })).toBeVisible();
  await page.clock.runFor(3_000);
  const sons = await lireSons();
  expect(tics(sons).length).toBeGreaterThan(0);
  expect(dings(sons)).toHaveLength(0);
});

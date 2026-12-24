import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { openLobby, openPhone, test, passerAuVote, trouverImposteur } from "./players";

// Audit WCAG 2 A et AA des écrans principaux, en 375 px (config de la suite).
// 127.0.0.2 reste sur la machine mais n'est pas tenu pour « local » par le
// lobby : le QR code et les boutons de partage sont donc audités, comme depuis
// l'adresse du réseau.
test.use({ baseURL: "http://127.0.0.2:3100" });

const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Aucune violation axe, aucun bouton visible de moins de 44 px de haut. */
async function auditer(page: Page, ecran: string): Promise<void> {
  // Un fondu en cours fausserait la mesure des contrastes.
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
    }
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const resume = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} : ${n.target.join(" ")} : ${n.any[0]?.message ?? v.help}`),
  );
  expect.soft(resume, `${ecran} : violations`).toEqual([]);

  const petits = await page
    .locator("button:visible, a.btn:visible, a.button:visible")
    .evaluateAll((elements) =>
      elements
        .map((el) => ({
          nom: el.textContent?.trim() || el.getAttribute("aria-label") || el.className,
          hauteur: (el as HTMLElement).offsetHeight,
        }))
        .filter((b) => b.hauteur < 44),
    );
  expect.soft(petits, `${ecran} : boutons de moins de 44 px`).toEqual([]);
}

async function terminer(host: Page): Promise<void> {
  await bouton(host, "Fin de la partie").click();
  await auditer(host, "confirmation de fin");
  await host.getByRole("dialog").getByRole("button", { name: "Oui, terminer" }).click();
}

/** Contraste du texte d'un bouton sur son fond, opacité comprise. */
function contraste(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    const rgb = (css: string) => css.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const fondPage = rgb(getComputedStyle(document.body).backgroundColor);
    const style = getComputedStyle(el);
    const opacite = Number(style.opacity);
    const composer = (couleur: string) =>
      rgb(couleur).map((c, i) => c * opacite + fondPage[i] * (1 - opacite));
    const luminance = (couleur: number[]) => {
      const [r, g, b] = couleur.map((c) => {
        const s = c / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [clair, sombre] = [
      luminance(composer(style.color)),
      luminance(composer(style.backgroundColor)),
    ].sort((a, b) => b - a);
    return (clair + 0.05) / (sombre + 0.05);
  });
}

test("Accueil : dix jeux avec leur règle, Faux-Culte masqué", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".game-card:not(.disabled) .game-card-title")).toHaveText([
    "Spyfall",
    "Undercover",
    "Rank King",
    "Blind Test",
    "Tout Pile",
    "Time's Up",
    "Qui suis-je ?",
    "Devine tête",
    "Une famille en or",
    "When I Dream",
  ]);
  await expect(page.getByText("Faux-Culte")).toHaveCount(0);
  for (const regle of await page.locator(".game-card:not(.disabled) .game-card-desc").allInnerTexts()) {
    expect(regle, regle).toMatch(/^[^.!?]+\.$|^[^.!]+: [^.!?]+\.$/);
  }
  await auditer(page, "accueil");
});

test("Bouton principal : contraste AA au repos, au survol et désactivé", async ({ page }) => {
  await page.goto("/qui-suis-je");
  const principal = bouton(page, "Commencer la partie");
  expect(await contraste(principal)).toBeGreaterThanOrEqual(4.5);

  await principal.hover();
  // Le survol n'ajoute qu'un voile sombre : opacité et couleurs restent entières.
  await expect(principal).not.toHaveCSS("box-shadow", "none");
  await expect(principal).toHaveCSS("opacity", "1");
  expect(await contraste(principal)).toBeGreaterThanOrEqual(4.5);

  await page.getByLabel(/Personnes célèbres/).uncheck();
  await page.getByLabel(/Personnages/).uncheck();
  await expect(principal).toBeDisabled();
  await expect(principal).toHaveCSS("opacity", "1");
  expect(await contraste(principal)).toBeGreaterThanOrEqual(4.5);
});

test("Accessibilité : Spyfall", async ({ browser }) => {
  const entree = await openPhone(browser, "/spyfall?code=ABCDE");
  await auditer(entree, "entrée par invitation");
  await entree.getByLabel("Votre pseudo").fill("Zoé");
  await bouton(entree, "Rejoindre").click();
  await expect(entree.locator(".error")).toBeVisible();
  await auditer(entree, "code de partie inconnu");
  const pseudos = ["Ana", "Ben", "Chloe", "Dan"];
  const pages = await openLobby(browser, "spyfall", pseudos);
  const [host, invite] = pages;
  await auditer(host, "lobby, hôte");
  await auditer(invite, "lobby, invité");
  await bouton(host, "Lancer la partie").click();
  await expect(host.getByRole("heading", { name: "Manche 1" })).toBeVisible();
  await auditer(host, "avant la discussion");
  await bouton(host, "Masquer mon rôle").click();
  await auditer(host, "rôle masqué");
  await bouton(host, "Afficher mon rôle").click();
  // Tous contre l'imposteur, pour auditer aussi sa devinette.
  const imposteur = await trouverImposteur(pages);
  await bouton(host, "Démarrer la discussion").click();
  await auditer(host, "discussion");
  await host.getByRole("button", { name: "Suspect : Ben" }).click();
  await host.getByRole("button", { name: "Afficher la liste des lieux" }).click();
  await host.locator(".location-list .bonus-option").first().click();
  await auditer(host, "discussion, suspect et lieu barré");
  await passerAuVote(host);
  for (const page of pages) {
    await expect(page.getByText("Qui est l'imposteur ?")).toBeVisible();
  }
  await auditer(host, "vote");
  // Un innocent éliminé : la reprise et l'écran de l'éliminé.
  const elimine = [1, 2, 3].find((i) => i !== imposteur)!;
  for (const [i, page] of pages.entries()) {
    const pour = i === elimine ? 0 : elimine;
    await page.locator(".vote-option", { hasText: pseudos[pour] }).click();
  }
  await expect(pages[elimine].getByText("Vous êtes éliminé : vous ne votez plus.")).toBeVisible();
  await auditer(host, "discussion reprise");
  await auditer(pages[elimine], "éliminé, discussion");
  await passerAuVote(host);
  await expect(pages[elimine].getByText("Vous ne votez plus. Attendez le résultat.")).toBeVisible();
  await auditer(pages[elimine], "éliminé, vote");
  for (const [i, page] of pages.entries()) {
    if (i === elimine) continue;
    const pour = i === imposteur ? [0, 1, 2, 3].find((j) => j !== i && j !== elimine)! : imposteur;
    await page.locator(".vote-option", { hasText: pseudos[pour] }).click();
  }
  const devin = pages[imposteur];
  await expect(devin.getByRole("heading", { name: "Devinez le lieu mystère" })).toBeVisible();
  await auditer(devin, "devinette du lieu");
  await devin.locator(".bonus-option").first().click();
  await expect(host.getByText("Fin de la manche 1")).toBeVisible();
  await auditer(host, "résultats de manche");
  await terminer(host);
  await expect(host.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
  await auditer(host, "classement final");
});

test("Accessibilité : Undercover", async ({ browser }) => {
  const entree = await openPhone(browser, "/undercover");
  await auditer(entree, "entrée");
  const pages = await openLobby(browser, "undercover", ["Ana", "Ben", "Chloe"]);
  const [host, invite] = pages;
  await auditer(host, "lobby, hôte");
  await auditer(invite, "lobby, invité");
  await bouton(host, "Lancer la partie").click();
  await expect(host.getByText(/Tour 1/)).toBeVisible();
  await auditer(host, "indices, hôte");
  await bouton(host, "Passer au vote").click();
  await expect(invite.locator(".vote-option").first()).toBeVisible();
  await auditer(invite, "vote");
  await terminer(host);
  await expect(host.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
  await auditer(host, "classement final");
});

test("Accessibilité : Rank King", async ({ browser }) => {
  const entree = await openPhone(browser, "/rank-king");
  await auditer(entree, "entrée");
  const pages = await openLobby(browser, "rank-king", ["Ana", "Ben", "Chloe", "Dan"]);
  const [host] = pages;
  await auditer(host, "lobby, hôte");
  await bouton(host, "Lancer la partie").click();
  for (const page of pages) {
    await expect(page.getByRole("heading", { name: "Manche 1/" })).toBeVisible();
  }
  await expect
    .poll(async () => {
      const n = await Promise.all(pages.map((p) => p.getByTestId("theme").count()));
      return n.indexOf(1);
    })
    .toBeGreaterThanOrEqual(0);
  const themes = await Promise.all(pages.map((p) => p.getByTestId("theme").count()));
  const roi = pages[themes.indexOf(1)];
  const autres = pages.filter((p) => p !== roi);
  await auditer(roi, "classement du Roi");
  await auditer(autres[0], "attente du Roi");
  await bouton(roi, "Valider le classement").click();
  await expect(autres[0].locator(".rk-option")).toHaveCount(4);
  await auditer(autres[0], "vote");
  for (const page of autres) await page.locator(".rk-option").first().click();
  await expect(host.getByTestId("revealed-theme")).toBeVisible();
  await auditer(host, "révélation");
  await terminer(host);
  await expect(host.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
  await auditer(host, "classement final");
});

test("Accessibilité : Blind Test", async ({ browser }) => {
  const entree = await openPhone(browser, "/blind-test");
  await auditer(entree, "entrée");
  const pages = await openLobby(browser, "blind-test", ["Max", "Ana", "Ben"], "Présents");
  const [animateur, ana, ben] = pages;
  await auditer(animateur, "lobby, animateur");
  await bouton(animateur, "Lancer la partie").click();
  await expect(ana.getByTestId("buzzer")).toHaveText("Fermé");
  await auditer(animateur, "buzzers fermés, animateur");
  await auditer(ana, "buzzer fermé");
  await bouton(animateur, "Ouvrir les buzzers").click();
  await expect(ana.getByTestId("buzzer")).toHaveText("Buzzer");
  await auditer(ana, "buzzer ouvert");
  await ana.getByTestId("buzzer").click();
  await expect(ben.getByTestId("buzzer")).toHaveText("Pris par Ana");
  await auditer(ana, "à vous");
  await auditer(ben, "pris");
  await auditer(animateur, "jugement, animateur");
  await bouton(animateur, "Mauvaise réponse").click();
  await expect(ana.getByTestId("buzzer")).toHaveText("Bloqué");
  await auditer(ana, "bloqué");
  await terminer(animateur);
  await expect(animateur.getByRole("heading", { name: "Fin de la partie" })).toBeVisible();
  await auditer(animateur, "classement final");
});

test("Accessibilité : Tout Pile", async ({ page }) => {
  await page.goto("/tout-pile");
  await auditer(page, "entrée");
  await bouton(page, "Commencer la partie").click();
  await auditer(page, "question");
  await page.getByRole("button", { name: "Signaler" }).click();
  await auditer(page, "signalement");
  await bouton(page, "Confirmer le signalement").click();
  await page.getByPlaceholder("Nombre").fill("100");
  await bouton(page, "Valider").click();
  await auditer(page, "devinette");
  await bouton(page, "+ Plus").click();
  await auditer(page, "révélation");
  await bouton(page, "Terminer la partie").click();
  await auditer(page, "résultats");
  await bouton(page, "Hub").click();
  await page.goto("/tout-pile/flags");
  await expect(page.locator(".tp-flag-item")).toHaveCount(1);
  await auditer(page, "questions signalées");
});

test("Accessibilité : Time's Up", async ({ page }) => {
  await page.clock.install();
  await page.goto("/times-up");
  await auditer(page, "entrée");
  await bouton(page, "Commencer la partie").click();
  await auditer(page, "règle de la manche");
  await bouton(page, "C'est parti").click();
  await auditer(page, "passage du téléphone");
  await bouton(page, "Prêt, lancer le tour").click();
  await auditer(page, "tour");
  await bouton(page, "Trouvé").click();
  await page.clock.fastForward(31_000);
  await bouton(page, "Prêt, lancer le tour").click();
  await page.clock.fastForward(31_000);
  await expect(page.getByRole("heading", { name: "Chaque équipe a joué" })).toBeVisible();
  await auditer(page, "choix");
  await bouton(page, "Passer à la manche 2").click();
  for (let manche = 2; manche <= 3; manche++) {
    await bouton(page, "C'est parti").click();
    await bouton(page, "Prêt, lancer le tour").click();
    await bouton(page, "Trouvé").click();
    await expect(page.getByRole("heading", { name: `Manche ${manche} terminée` })).toBeVisible();
    if (manche === 2) await auditer(page, "fin de manche");
    await bouton(page, manche < 3 ? "Manche suivante" : "Voir les résultats").click();
  }
  await expect(page.getByRole("heading", { name: "Résultats" })).toBeVisible();
  await auditer(page, "résultats");
});

test("Accessibilité : Qui suis-je ?", async ({ page }) => {
  await page.clock.install();
  await page.goto("/qui-suis-je");
  await auditer(page, "entrée");
  await bouton(page, "Commencer la partie").click();
  await auditer(page, "attente du joueur");
  await bouton(page, "Je suis prêt").click();
  await auditer(page, "décompte");
  await page.clock.runFor(3_500);
  await expect(page.getByTestId("carte")).toBeVisible();
  await auditer(page, "tour");
  await page.clock.fastForward(120_000);
  await expect(page.getByRole("heading", { name: "Temps écoulé !" })).toBeVisible();
  await auditer(page, "temps écoulé");
  await bouton(page, "Joueur suivant").click();
  await bouton(page, "Je suis prêt").click();
  await page.clock.runFor(3_500);
  await expect(page.getByTestId("carte")).toBeVisible();
  await page.clock.fastForward(120_000);
  await bouton(page, "Voir les résultats").click();
  await auditer(page, "résultats");
});

test("Accessibilité : Une famille en or", async ({ page }) => {
  await page.goto("/famille-en-or");
  await auditer(page, "entrée");
  await page.getByLabel("Nombre de manches").selectOption("1");
  await bouton(page, "Commencer la partie").click();
  await auditer(page, "animateur, face-à-face");
  await bouton(page, "Montrer le tableau").click();
  await auditer(page, "tableau");
  await bouton(page, "Vue animateur").click();
  await page.getByRole("button", { name: /^Main à / }).first().click();
  await page.locator(".feo-answer").first().click();
  for (let i = 0; i < 3; i++) await bouton(page, "Réponse fausse : une faute").click();
  await auditer(page, "animateur, vol");
  await bouton(page, "Vol raté : pas au tableau").click();
  await auditer(page, "animateur, fin de manche");
  await bouton(page, "Voir les résultats").click();
  await auditer(page, "résultats");

  await bouton(page, "Rejouer").click();
  await bouton(page, "Chacun son tour").click();
  await auditer(page, "entrée, chacun son tour");
  await bouton(page, "Commencer la partie").click();
  await page.getByRole("button", { name: /^Main à / }).first().click();
  for (let i = 0; i < 5; i++) await bouton(page, "Réponse fausse : une faute").click();
  await auditer(page, "animateur, une équipe sortie");
  await bouton(page, "Montrer le tableau").click();
  await auditer(page, "tableau, chacun son tour");
});

test("Accessibilité : When I Dream", async ({ browser }) => {
  const host = await openPhone(browser, "/when-i-dream/");
  await host.getByTestId("home-toggle-join-button").click();
  await auditer(host, "entrée");
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const code = (await host.getByTestId("lobby-code").innerText()).trim();
  const pages = [host];
  for (const pseudo of ["Ben", "Chloe", "Dan"]) {
    const page = await openPhone(browser, `/when-i-dream/?code=${code}`);
    await page.getByTestId("home-name-input").fill(pseudo);
    await page.getByTestId("home-join-button").click();
    pages.push(page);
  }
  await expect(host.getByTestId("lobby-player")).toHaveCount(4);
  await auditer(host, "lobby, hôte");
  await auditer(pages[1], "lobby, invité");
  await host.getByTestId("lobby-start-button").click();
  for (const page of pages) await expect(page.getByTestId("role-badge")).toBeVisible();
  const roles = await Promise.all(
    pages.map((p) => p.getByTestId("role-badge").getAttribute("data-role")),
  );
  const reveur = pages[roles.indexOf("dreamer")];
  const esprits = pages.filter((p) => p !== reveur);
  await auditer(reveur, "rôle du Rêveur");
  for (const [i, page] of esprits.entries()) await auditer(page, `rôle d'un esprit ${i + 1}`);
  for (const page of pages) await page.getByTestId("role-ready-button").click();
  for (const page of pages) await expect(page.getByTestId("night-screen")).toBeVisible();
  await auditer(reveur, "nuit, Rêveur");
  // Le Rêveur est tiré au sort : le joueur qui le suit arbitre toute la nuit.
  const rang = roles.indexOf("dreamer");
  const juge = pages[(rang + 1) % pages.length];
  const autre = pages[(rang + 2) % pages.length];
  await expect(juge.getByTestId("night-mark-found-button")).toBeEnabled();
  await auditer(juge, "nuit, arbitre");
  await auditer(autre, "nuit, autre esprit");
  await juge.getByTestId("night-mark-found-button").click();
  await auditer(autre, "nuit, après un mot trouvé");
  await autre.getByRole("button", { name: "Quitter la partie" }).click();
  await auditer(autre, "confirmation de départ");
  await autre.getByRole("button", { name: "Non" }).click();
  for (const page of pages) {
    await expect(page.getByTestId("day-screen")).toBeVisible({ timeout: 30_000 });
  }
  await auditer(reveur, "jour, récit du Rêveur");
  await auditer(juge, "jour, arbitre qui coche");
  await auditer(autre, "jour, attente");
  await juge.getByRole("checkbox").click();
  await juge.getByTestId("day-submit-recount-button").click();
  await expect(host.getByTestId("day-scores-section")).toBeVisible();
  await auditer(host, "jour, scores");
});

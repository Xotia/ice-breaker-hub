import { expect, type CDPSession, type Page } from "@playwright/test";
import { openPhone, test } from "./players";

// Saisie du code de partie : la valeur reste telle que tapée (un clavier Android
// en composition la perdait sinon), elle n'est normalisée qu'à l'envoi.

/** Frappe « qgrs » en composition, puis « 3 », comme un clavier virtuel. */
async function composer(cdp: CDPSession): Promise<void> {
  for (const text of ["q", "qg", "qgr", "qgrs"]) {
    await cdp.send("Input.imeSetComposition", {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
  }
  await cdp.send("Input.insertText", { text: "qgrs" });
  await cdp.send("Input.insertText", { text: "3" });
}

async function verifierSaisie(page: Page, champ: ReturnType<Page["locator"]>): Promise<void> {
  await champ.focus();
  await composer(await page.context().newCDPSession(page));
  await expect(champ).toHaveValue("qgrs3");
  await expect(champ).toHaveCSS("text-transform", "uppercase");
  await expect(champ).toHaveAttribute("autocapitalize", "characters");
  await expect(champ).not.toHaveAttribute("maxlength");
}

/** Le même code, en minuscules et collé avec des espaces. */
const colle = (code: string) => `  ${code.slice(0, 2)} ${code.slice(2)}  `.toLowerCase();

test("Code d'un jeu du hub : composition intacte, minuscules et espaces acceptés", async ({
  browser,
}) => {
  const host = await openPhone(browser, "/spyfall");
  await host.getByLabel("Votre pseudo").fill("Ana");
  await host.getByRole("button", { name: "Créer une partie" }).click();
  const code = await host.locator(".session-code").innerText();

  const invite = await openPhone(browser, "/spyfall");
  const champ = invite.getByLabel("Rejoindre avec un code");
  await verifierSaisie(invite, champ);
  await invite.getByLabel("Votre pseudo").fill("Ben");
  await champ.fill(colle(code));
  await invite.getByRole("button", { name: "Rejoindre", exact: true }).click();
  await expect(host.getByText("Joueurs (2)")).toBeVisible();
});

test("Code de When I Dream : composition intacte, minuscules et espaces acceptés", async ({
  browser,
}) => {
  const host = await openPhone(browser, "/when-i-dream/");
  await host.getByTestId("home-name-input").fill("Ana");
  await host.getByTestId("home-create-button").click();
  const code = (await host.getByTestId("lobby-code").innerText()).trim();

  const invite = await openPhone(browser, "/when-i-dream/");
  await invite.getByTestId("home-toggle-join-button").click();
  const champ = invite.getByTestId("home-join-code-input");
  await verifierSaisie(invite, champ);
  await invite.getByTestId("home-name-input").fill("Ben");
  await champ.fill(colle(code));
  await invite.getByTestId("home-join-button").click();
  await expect(host.getByTestId("lobby-player")).toHaveCount(2);
});

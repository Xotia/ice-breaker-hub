import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

const PORT = 3203;
const serveur = base.webServer as Exclude<typeof base.webServer, unknown[] | undefined>;

// Parties à 8 joueurs mélangés (`npm run test:soiree`), à part de `npm test`.
// Même serveur que la suite, sur un autre port. Pas de `use` : chaque joueur
// règle son propre téléphone, et Firefox refuse `isMobile`.
export default defineConfig({
  testDir: "e2e-soiree",
  outputDir: "test-results/soiree",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  webServer: {
    ...serveur,
    url: `http://127.0.0.1:${PORT}/health`,
    env: { ...serveur.env, PORT: String(PORT) },
  },
});

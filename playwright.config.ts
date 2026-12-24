import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const PORT = 3100;
// Port public, derrière le portail (e2e/acces-distant.spec.ts). Clé de test.
const PUBLIC_PORT = 3101;
// Journal sur disque du serveur de test (e2e/journal.spec.ts).
export const JOURNAL_DIR = join(tmpdir(), "ice-breaker-journal-e2e");

// Un seul serveur pour toute la suite, sur l'application compilée, avec une
// base en mémoire. `127.0.0.1` et non `localhost` : voir e2e/players.ts.
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node apps/backend/dist/main.js",
    url: `http://127.0.0.1:${PORT}/health`,
    // Chrono de Spyfall, quand l'hôte en choisit un, raccourci à 8 s.
    env: {
      PORT: String(PORT),
      PUBLIC_PORT: String(PUBLIC_PORT),
      PUBLIC_ACCESS_KEY: "cle-des-tests-e2e-0123456789abcdef",
      DATABASE_PATH: ":memory:",
      JOURNAL_DIR,
      SPYFALL_DISCUSSION_MS: "8000",
      // Nuit de When I Dream raccourcie à 8 s (120 s en vrai).
      WHEN_I_DREAM_NIGHT_MS: "8000",
      // Chrono de vote de Rank King, quand l'hôte en choisit un, raccourci à 10 s.
      RANK_KING_VOTE_MS: "10000",
    },
  },
});

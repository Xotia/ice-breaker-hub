/**
 * Configuration lue dans l'environnement. When I Dream tourne dans le processus
 * du hub : le port et le CORS sont ceux du backend, il ne reste que la durée
 * de la nuit (raccourcie par les tests de bout en bout).
 */

const DEFAULT_NIGHT_DURATION_MS = 120_000;

/** Entier strictement positif, sinon la valeur par défaut. */
function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export const config = {
  nightDurationMs: parsePositiveInt(process.env.WHEN_I_DREAM_NIGHT_MS, DEFAULT_NIGHT_DURATION_MS),
};

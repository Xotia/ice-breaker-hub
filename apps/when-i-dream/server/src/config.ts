/**
 * Configuration lue dans l'environnement. When I Dream tourne dans le processus
 * du hub : le port et le CORS sont ceux du backend. Il ne reste que
 * `WHEN_I_DREAM_NIGHT_MS`, qui impose la durée de la nuit quel que soit le
 * réglage du salon (tests de bout en bout).
 */

/** Entier strictement positif, sinon rien. */
function parsePositiveInt(raw: string | undefined): number | undefined {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export const config = {
  forcedNightMs: parsePositiveInt(process.env.WHEN_I_DREAM_NIGHT_MS),
};

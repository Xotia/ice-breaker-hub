// Constantes de la logique de jeu Spyfall.

// Durée de la phase de discussion (5 min en prod). Réductible en dev/test via la
// variable d'environnement `SPYFALL_DISCUSSION_MS` (voir §Étape 11 du plan).
export const DISCUSSION_DURATION_MS =
  Number(process.env.SPYFALL_DISCUSSION_MS) || 5 * 60 * 1000;

// Nombre minimal de joueurs pour démarrer une manche (1 imposteur + 2 innocents).
export const MIN_PLAYERS = 3;

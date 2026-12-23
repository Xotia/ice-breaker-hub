// Constantes de la logique de jeu Spyfall.

// En test seulement, `SPYFALL_DISCUSSION_MS` remplace la durée du chrono choisi.
// Sans chrono choisi, il n'y a pas d'échéance.
export const DISCUSSION_OVERRIDE_MS =
  Number(process.env.SPYFALL_DISCUSSION_MS) || null;

// Nombre minimal de joueurs pour démarrer une manche (1 imposteur + 2 innocents).
export const MIN_PLAYERS = 3;

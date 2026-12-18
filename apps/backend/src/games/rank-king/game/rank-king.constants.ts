// Constantes de la logique de jeu Rank King.

// Joueurs pour jouer : le Roi, plus au moins 3 joueurs classés qui votent.
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;

// Durée du vote sur le thème. `RANK_KING_VOTE_MS` la raccourcit pour les tests.
export const VOTE_DURATION_MS =
  Number(process.env.RANK_KING_VOTE_MS) || 45 * 1000;

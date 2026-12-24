// Constantes de la logique de jeu Rank King.

// Joueurs pour jouer : le Roi, plus au moins 3 joueurs classés qui votent.
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;

// Tests : quand l'hôte a réglé un chrono de vote, il dure ce nombre de ms.
export const VOTE_OVERRIDE_MS = Number(process.env.RANK_KING_VOTE_MS) || null;

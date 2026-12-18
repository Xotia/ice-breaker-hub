// Règles de config mirroirs du serveur (`rank-king.constants.ts`,
// `rank-king-game.logic.ts`). Séparé des composants pour Fast Refresh.

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const MAX_ROUNDS = 10;

/** Un tour de table, 6 manches au plus. */
export function defaultRoundCount(playerCount: number): number {
  return Math.min(playerCount, 6);
}

/** La partie peut démarrer avec ce nombre de joueurs. */
export function canStart(playerCount: number): boolean {
  return playerCount >= MIN_PLAYERS && playerCount <= MAX_PLAYERS;
}

import type { Socket } from 'socket.io';

/** Jeux qui créent des sessions, avec le nom montré aux joueurs. */
export const GAME_NAMES = {
  spyfall: 'Spyfall',
  undercover: 'Undercover',
  'rank-king': 'Rank King',
  'blind-test': 'Blind Test',
  fauxculte: 'Faux-Culte',
  'devine-tete': 'Devine tête',
} as const;

export type GameId = keyof typeof GAME_NAMES;

/** Refus définitif : le client l'affiche et cesse de se reconnecter. */
export const SESSION_REFUSED_EVENT = 'session-refused';

export function isGameId(value: unknown): value is GameId {
  return typeof value === 'string' && Object.hasOwn(GAME_NAMES, value);
}

/**
 * Refuse la jointure d'une session créée par un autre jeu, et le dit au client.
 * Une session sans jeu enregistré reste acceptée partout.
 */
export function refuseOtherGame(
  client: Socket,
  session: { game?: GameId | null },
  expected: GameId,
): boolean {
  if (!session.game || session.game === expected) {
    return false;
  }
  const name = GAME_NAMES[session.game];
  const de = /^[AEIOU]/.test(name) ? "d'" : 'de ';
  client.emit(SESSION_REFUSED_EVENT, {
    message: `Ce code est celui d'une partie ${de}${name}.`,
  });
  return true;
}

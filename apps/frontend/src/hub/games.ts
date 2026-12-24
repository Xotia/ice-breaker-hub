// Les jeux qui créent des sessions. À compléter pour tout nouveau jeu en réseau,
// avec `GAME_NAMES` côté serveur (voir docs/NOUVEAU_JEU.md).

import { AVATARS as BLIND_TEST_AVATARS } from '../games/blind-test/lib/avatars';
import { useGameStore as useBlindTestStore } from '../games/blind-test/store/gameStore';
import { useGameStore as useDevineTeteStore } from '../games/devine-tete/store/gameStore';
import { AVATARS as DEVINE_TETE_AVATARS } from '../games/devine-tete/lib/avatars';
import { useGameStore as useFauxculteStore } from '../games/fauxculte/store/gameStore';
import { AVATARS as RANK_KING_AVATARS } from '../games/rank-king/lib/avatars';
import { useGameStore as useRankKingStore } from '../games/rank-king/store/gameStore';
import { AVATARS as SPYFALL_AVATARS } from '../games/spyfall/lib/avatars';
import { useGameStore as useSpyfallStore } from '../games/spyfall/store/gameStore';
import { AVATARS as UNDERCOVER_AVATARS } from '../games/undercover/lib/avatars';
import { useGameStore as useUndercoverStore } from '../games/undercover/store/gameStore';

interface Game {
  /** Avatars proposés par le jeu ; absent si tous sont acceptés. */
  avatars?: readonly string[];
  /** Efface une éventuelle partie précédente, sinon le lobby y renverrait. */
  reset: () => void;
}

export const GAMES = {
  spyfall: { avatars: SPYFALL_AVATARS, reset: () => useSpyfallStore.getState().reset() },
  undercover: { avatars: UNDERCOVER_AVATARS, reset: () => useUndercoverStore.getState().reset() },
  'rank-king': { avatars: RANK_KING_AVATARS, reset: () => useRankKingStore.getState().reset() },
  'blind-test': { avatars: BLIND_TEST_AVATARS, reset: () => useBlindTestStore.getState().reset() },
  fauxculte: { reset: () => useFauxculteStore.getState().reset() },
  'devine-tete': { avatars: DEVINE_TETE_AVATARS, reset: () => useDevineTeteStore.getState().reset() },
} satisfies Record<string, Game>;

export type GameId = keyof typeof GAMES;

/** L'avatar choisi, ou le premier du jeu s'il n'y existe pas. */
export function avatarFor(game: GameId, avatar: string): string {
  const { avatars }: Game = GAMES[game];
  return !avatars || avatars.includes(avatar) ? avatar : avatars[0];
}

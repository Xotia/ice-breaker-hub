// Logique pure de Devine tête : réglages, distribution des noms, ordre
// d'arrivée et points. Une action périmée (manche passée, appui en double) rend
// `null` ; une action impossible est refusée avec une `BadRequestException`.

import { BadRequestException } from '@nestjs/common';
import { CATEGORIES, CategoryId } from '../data/devine-tete-names';

export const MIN_PLAYERS = 2;

export type Phase = 'lobby' | 'round' | 'recap';

export interface Participant {
  playerId: string;
  name: string;
  /** Ordre d'arrivée (1 = premier), `null` tant que le joueur cherche. */
  rank: number | null;
}

export interface DevineTeteState {
  phase: Phase;
  round: number;
  categories: CategoryId[];
  /** Rappel de règle affiché à tous ; l'appli ne l'arbitre pas. */
  replayAfterYes: boolean;
  participants: Participant[];
  /** Joueurs au début de la manche : base du barème, départs compris. */
  startCount: number;
  /** Points cumulés par joueur. */
  scores: Record<string, number>;
  /** Noms déjà distribués, évités jusqu'à épuisement. */
  usedNames: string[];
}

export type Rng = () => number;

export function initialState(): DevineTeteState {
  return {
    phase: 'lobby',
    round: 0,
    categories: CATEGORIES.map((c) => c.id),
    replayAfterYes: false,
    participants: [],
    startCount: 0,
    scores: {},
    usedNames: [],
  };
}

export function setSettings(
  state: DevineTeteState,
  settings: { categories?: unknown; replayAfterYes?: unknown },
): DevineTeteState {
  if (state.phase === 'round') {
    throw new BadRequestException('Impossible pendant une manche');
  }
  const { categories, replayAfterYes } = settings;
  if (!Array.isArray(categories) || typeof replayAfterYes !== 'boolean') {
    throw new BadRequestException('Réglages invalides');
  }
  const chosen = CATEGORIES.map((c) => c.id).filter((id) =>
    categories.includes(id),
  );
  if (chosen.length === 0) {
    throw new BadRequestException('Choisissez au moins une catégorie');
  }
  return { ...state, categories: chosen, replayAfterYes };
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** `expectedRound` : la manche que l'hôte voit, contre un double appui. */
export function startRound(
  state: DevineTeteState,
  playerIds: readonly string[],
  expectedRound: unknown,
  rng: Rng = Math.random,
): DevineTeteState | null {
  if (state.phase === 'round' || expectedRound !== state.round) {
    return null;
  }
  if (playerIds.length < MIN_PLAYERS) {
    throw new BadRequestException(`Il faut au moins ${MIN_PLAYERS} joueurs`);
  }
  const pool: string[] = CATEGORIES.filter((c) =>
    state.categories.includes(c.id),
  ).flatMap((c) => [...c.names]);
  if (playerIds.length > pool.length) {
    throw new BadRequestException('Pas assez de noms pour autant de joueurs');
  }
  let used = state.usedNames;
  let fresh = pool.filter((name) => !used.includes(name));
  if (fresh.length < playerIds.length) {
    used = [];
    fresh = pool;
  }
  const names = shuffle(fresh, rng).slice(0, playerIds.length);
  return {
    ...state,
    phase: 'round',
    round: state.round + 1,
    participants: playerIds.map((playerId, i) => ({
      playerId,
      name: names[i],
      rank: null,
    })),
    startCount: playerIds.length,
    usedNames: [...used, ...names],
  };
}

/** Points d'une arrivée : le premier en a autant qu'il y avait de joueurs. */
export function pointsFor(state: DevineTeteState, rank: number | null): number {
  return rank === null ? 0 : state.startCount - rank + 1;
}

/** La manche se ferme d'elle-même quand plus personne ne cherche. */
function closeIfDone(state: DevineTeteState): DevineTeteState {
  return state.phase === 'round' &&
    state.participants.every((p) => p.rank !== null)
    ? { ...state, phase: 'recap' }
    : state;
}

export function markFound(
  state: DevineTeteState,
  playerId: string,
  round: unknown,
): DevineTeteState | null {
  const player = state.participants.find((p) => p.playerId === playerId);
  if (
    state.phase !== 'round' ||
    round !== state.round ||
    !player ||
    player.rank !== null
  ) {
    return null;
  }
  const rank = state.participants.filter((p) => p.rank !== null).length + 1;
  return closeIfDone({
    ...state,
    participants: state.participants.map((p) =>
      p === player ? { ...p, rank } : p,
    ),
    scores: {
      ...state.scores,
      [playerId]: (state.scores[playerId] ?? 0) + pointsFor(state, rank),
    },
  });
}

export function endRound(
  state: DevineTeteState,
  round: unknown,
): DevineTeteState | null {
  if (state.phase !== 'round' || round !== state.round) {
    return null;
  }
  return { ...state, phase: 'recap' };
}

/**
 * Départ définitif : qui cherchait encore sort de la manche et ne la bloque
 * plus. Qui avait trouvé garde sa place dans l'ordre d'arrivée.
 */
export function removePlayer(
  state: DevineTeteState,
  playerId: string,
): DevineTeteState {
  // Une manche finie garde son classement tel quel.
  if (state.phase !== 'round') {
    return state;
  }
  return closeIfDone({
    ...state,
    participants: state.participants.filter(
      (p) => p.playerId !== playerId || p.rank !== null,
    ),
  });
}

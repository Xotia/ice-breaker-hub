// Ce que reçoit un téléphone : son nom à lui seulement tant que la manche dure.
// Le front reprend ces types (store/gameStore.ts).

import type { Player } from '../../../auth/entities/player.entity';
import { CATEGORIES } from '../data/devine-tete-names';
import { DevineTeteState, pointsFor } from './devine-tete.logic';

export function buildView(
  state: DevineTeteState,
  everyone: readonly Player[],
  session: { id: string; hostPlayerId: string | null; ended: boolean },
  viewerId: string,
) {
  const present = everyone.filter((p) => !p.leftAt);
  const byId = new Map(everyone.map((p) => [p.id, p]));
  const who = (playerId: string) => ({
    playerId,
    pseudo: byId.get(playerId)?.pseudo ?? 'Joueur parti',
    avatar: byId.get(playerId)?.avatar ?? '🙂',
    left: !!byId.get(playerId)?.leftAt,
  });
  const mine = state.participants.find((p) => p.playerId === viewerId);
  const scored = new Set([
    ...present.map((p) => p.id),
    ...Object.keys(state.scores),
  ]);

  return {
    sessionId: session.id,
    you: viewerId,
    hostPlayerId: session.hostPlayerId,
    ended: session.ended,
    phase: state.phase,
    round: state.round,
    replayAfterYes: state.replayAfterYes,
    categories: state.categories as string[],
    availableCategories: CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      count: c.names.length,
    })),
    players: present.map((p) => ({
      ...who(p.id),
      connected: !!p.socketId,
    })),
    progress: {
      found: state.participants.filter((p) => p.rank !== null).length,
      total: state.participants.length,
    },
    me: mine
      ? {
          name: mine.name,
          rank: mine.rank,
          points: pointsFor(state, mine.rank),
        }
      : null,
    // Ceux qui n'ont pas trouvé viennent après les arrivés, sans rang.
    ranking:
      state.phase === 'recap'
        ? [...state.participants]
            .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
            .map((p) => ({
              ...who(p.playerId),
              name: p.name,
              rank: p.rank,
              points: pointsFor(state, p.rank),
            }))
        : [],
    scores: [...scored]
      .map((id) => ({ ...who(id), points: state.scores[id] ?? 0 }))
      .sort((a, b) => b.points - a.points),
  };
}

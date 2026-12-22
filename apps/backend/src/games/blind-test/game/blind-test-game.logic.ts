// Règles pures de Blind Test : aucune dépendance NestJS / TypeORM, aucun
// aléa. Chaque fonction rend un nouvel extrait (ou le même, inchangé) sans
// modifier son argument. `BlindTestGameService` orchestre la persistance.
//
// `eligible` désigne les joueurs qui peuvent buzzer : tous ceux de la partie,
// partis et animateur exclus.

import {
  BlindTestPhase,
  ExtractOutcome,
  type IBlindTestExtract,
  type IBlindTestScore,
} from '@blind-test/shared';

/** Premier extrait, ou suivant : buzzers fermés. */
export function newExtract(number: number): IBlindTestExtract {
  return {
    number,
    phase: BlindTestPhase.CLOSED,
    buzzedBy: null,
    blocked: [],
    outcome: null,
    winnerId: null,
  };
}

function ended(
  extract: IBlindTestExtract,
  outcome: ExtractOutcome,
  winnerId: string | null = null,
): IBlindTestExtract {
  return {
    ...extract,
    phase: BlindTestPhase.ENDED,
    buzzedBy: null,
    outcome,
    winnerId,
  };
}

/** Vrai si un joueur éligible non bloqué peut encore buzzer. */
export function hasFreePlayer(
  extract: IBlindTestExtract,
  eligible: readonly string[],
): boolean {
  const blocked = new Set(extract.blocked);
  return eligible.some((id) => !blocked.has(id));
}

/** L'animateur ouvre les buzzers (seulement depuis CLOSED). */
export function openBuzzers(extract: IBlindTestExtract): IBlindTestExtract {
  if (extract.phase !== BlindTestPhase.CLOSED) return extract;
  return { ...extract, phase: BlindTestPhase.OPEN };
}

export interface BuzzResult {
  extract: IBlindTestExtract;
  accepted: boolean;
}

/**
 * Un joueur buzze. Accepté seulement si les buzzers sont ouverts, que l'extrait
 * est celui du buzz, et que le joueur est éligible et non bloqué. Le premier
 * accepté prend la main : les suivants trouvent la phase BUZZED et sont refusés.
 */
export function buzz(
  extract: IBlindTestExtract,
  playerId: string,
  extractNumber: unknown,
  eligible: readonly string[],
): BuzzResult {
  const refused = { extract, accepted: false };
  if (
    extractNumber !== extract.number ||
    extract.phase !== BlindTestPhase.OPEN ||
    !eligible.includes(playerId) ||
    extract.blocked.includes(playerId)
  ) {
    return refused;
  }
  return {
    extract: { ...extract, phase: BlindTestPhase.BUZZED, buzzedBy: playerId },
    accepted: true,
  };
}

export interface JudgeResult {
  extract: IBlindTestExtract;
  /** Joueur qui marque un point, s'il y en a un. */
  scorerId: string | null;
}

/** Bonne réponse : +1 au joueur qui a la main, extrait terminé. */
export function markCorrect(extract: IBlindTestExtract): JudgeResult {
  if (extract.phase !== BlindTestPhase.BUZZED || !extract.buzzedBy) {
    return { extract, scorerId: null };
  }
  const scorerId = extract.buzzedBy;
  return {
    extract: ended(extract, ExtractOutcome.CORRECT, scorerId),
    scorerId,
  };
}

/**
 * Mauvaise réponse : le joueur est bloqué pour cet extrait et les buzzers
 * rouvrent ; si plus personne ne peut buzzer, l'extrait se termine sans point.
 */
export function markWrong(
  extract: IBlindTestExtract,
  eligible: readonly string[],
): IBlindTestExtract {
  if (extract.phase !== BlindTestPhase.BUZZED || !extract.buzzedBy) {
    return extract;
  }
  const reopened: IBlindTestExtract = {
    ...extract,
    phase: BlindTestPhase.OPEN,
    buzzedBy: null,
    blocked: [...extract.blocked, extract.buzzedBy],
  };
  return hasFreePlayer(reopened, eligible)
    ? reopened
    : ended(reopened, ExtractOutcome.ALL_BLOCKED);
}

/** « Passer l'extrait » : terminé sans point, depuis n'importe quelle phase active. */
export function skip(extract: IBlindTestExtract): IBlindTestExtract {
  if (extract.phase === BlindTestPhase.ENDED) return extract;
  return ended(extract, ExtractOutcome.SKIPPED);
}

/**
 * Remet l'extrait en cohérence quand la liste des joueurs éligibles change
 * (départ, nouvel animateur) :
 * - un bloqué parti est retiré de la liste des bloqués ;
 * - celui qui avait la main et n'est plus éligible la perd, les buzzers rouvrent ;
 * - plus personne à qui ouvrir : l'extrait se termine sans point.
 */
export function reconcile(
  extract: IBlindTestExtract,
  eligible: readonly string[],
): IBlindTestExtract {
  if (extract.phase === BlindTestPhase.ENDED) return extract;
  let next: IBlindTestExtract = {
    ...extract,
    blocked: extract.blocked.filter((id) => eligible.includes(id)),
  };
  if (next.buzzedBy && !eligible.includes(next.buzzedBy)) {
    next = { ...next, phase: BlindTestPhase.OPEN, buzzedBy: null };
  }
  const open =
    next.phase === BlindTestPhase.OPEN || next.phase === BlindTestPhase.BUZZED;
  if (open && !hasFreePlayer(next, eligible)) {
    return ended(next, ExtractOutcome.ALL_BLOCKED);
  }
  return next;
}

/** +1 pour un joueur (copie). */
export function addPoint(
  scores: Readonly<Record<string, number>>,
  playerId: string,
): Record<string, number> {
  return { ...scores, [playerId]: (scores[playerId] ?? 0) + 1 };
}

/**
 * Classement des joueurs `playerIds` (zéro point compris), du plus haut au plus
 * bas, avec égalités : 3, 3, 1 donne les rangs 1, 1, 3. À égalité de points,
 * l'ordre de `playerIds` (ordre d'arrivée) est conservé.
 */
export function rankScores(
  scores: Readonly<Record<string, number>>,
  playerIds: readonly string[],
): IBlindTestScore[] {
  const rows = playerIds
    .map((playerId, index) => ({
      playerId,
      points: scores[playerId] ?? 0,
      index,
    }))
    .sort((a, b) => b.points - a.points || a.index - b.index);
  return rows.map((row) => {
    const firstOfGroup = rows.findIndex((r) => r.points === row.points);
    return {
      playerId: row.playerId,
      points: row.points,
      rank: firstOfGroup + 1,
    };
  });
}

/** Animateur après un départ : l'hôte en place, à défaut le premier joueur restant. */
export function successorAnimator(
  hostPlayerId: string | null,
  remainingIds: readonly string[],
  leavingId: string,
): string | null {
  if (
    hostPlayerId &&
    hostPlayerId !== leavingId &&
    remainingIds.includes(hostPlayerId)
  ) {
    return hostPlayerId;
  }
  return remainingIds.find((id) => id !== leavingId) ?? null;
}

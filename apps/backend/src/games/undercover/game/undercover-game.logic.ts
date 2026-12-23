// Règles pures du jeu Undercover — aucune dépendance NestJS / TypeORM.
//
// Tout ce qui est ici est déterministe (à source d'aléa près, injectable via `rng`)
// et sans effet de bord, afin d'être testable unitairement sans base de données.
// Le `UndercoverGameService` orchestre la persistance et délègue les décisions ici.

import { UndercoverPhase } from '@undercover/shared';
import type { UndercoverRoleName, UndercoverWinner } from '@undercover/shared';

/** Source d'aléa injectable (compatible `Math.random`). */
export type RandomFn = () => number;

/** Paire de mots tirée pour une manche. */
export interface WordPair {
  civilian: string;
  undercover: string;
}

/** Attribution de rôle calculée pour un joueur d'une manche. */
export interface RoleAssignment {
  playerId: string;
  role: UndercoverRoleName;
  word: string | null;
}

// ---------------------------------------------------------------------------
// Helpers d'aléa (mêmes helpers que spyfall-game.logic.ts)
// ---------------------------------------------------------------------------

/** Retourne un élément au hasard du tableau. */
export function pickRandom<T>(
  items: readonly T[],
  rng: RandomFn = Math.random,
): T {
  if (items.length === 0) {
    throw new Error('pickRandom: tableau vide');
  }
  return items[Math.floor(rng() * items.length)];
}

/** Mélange (copie) le tableau — Fisher-Yates. */
export function shuffle<T>(
  items: readonly T[],
  rng: RandomFn = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Distribution des rôles
// ---------------------------------------------------------------------------

/**
 * Distribue les rôles d'une manche : `undercoverCount` UNDERCOVER (mot B), au
 * plus 1 MRWHITE (aucun mot) si `mrWhiteEnabled`, le reste CIVILIAN (mot A).
 * Le nombre d'infiltrés (undercover + mr. white) est configuré manuellement par
 * l'hôte — aucun scaling automatique par nombre de joueurs.
 *
 * Renvoie, en plus des attributions par joueur, `civilianWord`/`undercoverWord`
 * (après application éventuelle du swap de polarité) : l'appelant doit
 * persister CES valeurs (et non `wordPair.civilian`/`wordPair.undercover`
 * directement), sous peine de désynchronisation entre le mot annoncé par
 * manche et le mot réellement distribué aux joueurs.
 *
 * @throws si la config ne laisse pas au moins 1 civil.
 */
export function assignRoles(
  playerIds: readonly string[],
  undercoverCount: number,
  mrWhiteEnabled: boolean,
  wordPair: WordPair,
  rng: RandomFn = Math.random,
): {
  assignments: RoleAssignment[];
  civilianWord: string;
  undercoverWord: string;
} {
  const mrWhiteSlots = mrWhiteEnabled ? 1 : 0;
  const infiltratorCount = undercoverCount + mrWhiteSlots;
  if (infiltratorCount >= playerIds.length) {
    throw new Error(
      `assignRoles: la config (${undercoverCount} undercover${
        mrWhiteEnabled ? ' + 1 Mr. White' : ''
      }) ne laisse aucun civil pour ${playerIds.length} joueurs`,
    );
  }

  // Tirage aléatoire de la polarité : évite que le mot "civilian" de la paire
  // soit systématiquement celui des innocents, ce qui permettrait à un joueur
  // de mémoriser quelle moitié de la paire correspond à quel camp.
  const swapped = rng() < 0.5;
  const civilianWord = swapped ? wordPair.undercover : wordPair.civilian;
  const undercoverWord = swapped ? wordPair.civilian : wordPair.undercover;

  const shuffled = shuffle(playerIds, rng);
  const assignments = shuffled.map((playerId, index) => {
    if (index < undercoverCount) {
      return {
        playerId,
        role: 'UNDERCOVER' as UndercoverRoleName,
        word: undercoverWord,
      };
    }
    if (mrWhiteEnabled && index < undercoverCount + mrWhiteSlots) {
      return { playerId, role: 'MRWHITE' as UndercoverRoleName, word: null };
    }
    return {
      playerId,
      role: 'CIVILIAN' as UndercoverRoleName,
      word: civilianWord,
    };
  });

  return { assignments, civilianWord, undercoverWord };
}

// ---------------------------------------------------------------------------
// Ordre de parole
// ---------------------------------------------------------------------------

/**
 * Garantit que Mr. White ne décrit jamais en premier : il n'a aucun mot, donc
 * rien à décrire avant d'avoir entendu au moins une description des autres
 * joueurs (sinon il n'a aucune base pour bluffer). S'il tombe en première
 * position de `turnOrder`, on le permute avec un autre joueur tiré au hasard
 * (jamais lui-même). Ne modifie pas `turnOrder` en place.
 */
export function ensureMrWhiteNotFirst(
  turnOrder: readonly string[],
  mrWhitePlayerId: string | null,
  rng: RandomFn = Math.random,
): string[] {
  if (mrWhitePlayerId === null || turnOrder[0] !== mrWhitePlayerId) {
    return [...turnOrder];
  }
  const swapIndex = 1 + Math.floor(rng() * (turnOrder.length - 1));
  const copy = [...turnOrder];
  [copy[0], copy[swapIndex]] = [copy[swapIndex], copy[0]];
  return copy;
}

// ---------------------------------------------------------------------------
// Vote
// ---------------------------------------------------------------------------

/**
 * Détermine l'éliminé à partir des votes : le joueur ayant la majorité
 * **stricte** (plus de votes que tout autre, sans égalité au sommet). En cas
 * d'égalité au sommet ou d'absence de votes, aucune élimination (`null`) — la
 * manche revient en DESCRIPTION pour un nouveau tour (choix de simplicité du
 * porteur de projet, pas de sous-phase de bris d'égalité).
 */
export function tallyVotes(
  votes: readonly { voterId: string; votedPlayerId: string }[],
): { eliminatedPlayerId: string | null } {
  const counts: Record<string, number> = {};
  for (const vote of votes) {
    counts[vote.votedPlayerId] = (counts[vote.votedPlayerId] ?? 0) + 1;
  }

  let eliminatedPlayerId: string | null = null;
  let bestCount = 0;
  let tie = false;
  for (const [playerId, count] of Object.entries(counts)) {
    if (count > bestCount) {
      bestCount = count;
      eliminatedPlayerId = playerId;
      tie = false;
    } else if (count === bestCount) {
      tie = true;
    }
  }

  return { eliminatedPlayerId: tie ? null : eliminatedPlayerId };
}

// ---------------------------------------------------------------------------
// Condition de victoire
// ---------------------------------------------------------------------------

/**
 * Détermine si une faction a gagné à l'état courant des rôles :
 * - plus aucun infiltré (undercover + mr. white) vivant → CIVILIANS ;
 * - il reste un civil au plus, avec au moins un infiltré → INFILTRATORS ;
 * - sinon la manche continue, avec les mêmes mots et rôles (`null`).
 */
export function checkWinner(
  roles: readonly { role: UndercoverRoleName; eliminated: boolean }[],
): UndercoverWinner | null {
  const alive = roles.filter((r) => !r.eliminated);
  const aliveCivilians = alive.filter((r) => r.role === 'CIVILIAN').length;
  const aliveUndercover = alive.filter((r) => r.role === 'UNDERCOVER').length;
  const aliveMrWhite = alive.filter((r) => r.role === 'MRWHITE').length;

  if (aliveUndercover === 0 && aliveMrWhite === 0) {
    return 'CIVILIANS';
  }
  if (aliveCivilians <= 1) {
    return 'INFILTRATORS';
  }
  return null;
}

/**
 * Une manche ne doit pas être gagnée dès la distribution : au moins 1 infiltré
 * et 2 civils. `undercoverCount` vient du client : entier positif ou nul exigé.
 */
export function isRoundConfigValid(
  undercoverCount: number,
  mrWhiteEnabled: boolean,
  playerCount: number,
): boolean {
  if (!Number.isInteger(undercoverCount) || undercoverCount < 0) {
    return false;
  }
  const infiltratorCount = undercoverCount + (mrWhiteEnabled ? 1 : 0);
  return infiltratorCount >= 1 && playerCount - infiltratorCount >= 2;
}

// ---------------------------------------------------------------------------
// Devinette Mr. White
// ---------------------------------------------------------------------------

/**
 * Forme d'un mot pour une comparaison tolérante : casse, accents, ligatures,
 * espaces, tirets et apostrophes ignorés. Le pluriel compte.
 */
export function normalizeWord(word: string): string {
  return word
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[\s\p{Pd}'’]/gu, '');
}

/** Compare la devinette de Mr. White au mot civil réel (voir `normalizeWord`). */
export function resolveMrWhiteGuess(
  guess: string,
  civilianWord: string,
): boolean {
  return normalizeWord(guess) === normalizeWord(civilianWord);
}

// ---------------------------------------------------------------------------
// Fin de vote
// ---------------------------------------------------------------------------

/**
 * Vrai quand chaque votant attendu a voté (au moins un votant). Un vote de
 * quelqu'un qui n'est plus attendu (éliminé, déconnecté, parti) ne compte pas.
 */
export function allVotersHaveVoted(
  voterIds: readonly string[],
  votes: readonly { voterId: string }[],
): boolean {
  if (voterIds.length === 0) {
    return false;
  }
  const hasVoted = new Set(votes.map((v) => v.voterId));
  return voterIds.every((id) => hasVoted.has(id));
}

// ---------------------------------------------------------------------------
// Départ en pleine manche
// ---------------------------------------------------------------------------

/** Suite à donner à la manche quand un joueur la quitte. */
export interface DepartureOutcome {
  /** Le partant avait un rôle dans la manche (sinon rien ne change). */
  hadRole: boolean;
  /** Son départ compte comme une élimination. */
  markEliminated: boolean;
  /** Victoire recalculée sans lui ; `null` si la manche continue. */
  winner: UndercoverWinner | null;
  /**
   * `ROUND_RESULTS` si une faction gagne ; `DESCRIPTION` (tour suivant) si Mr.
   * White partait pendant sa devinette sans que la manche soit gagnée ; `null`
   * si la phase ne change pas.
   */
  nextPhase: UndercoverPhase | null;
}

/**
 * Un départ en pleine manche vaut une élimination : la victoire est recalculée.
 * Mr. White parti ne devine pas : pendant `MRWHITE_GUESS`, c'est une devinette
 * ratée, puis la victoire est recalculée comme après une mauvaise réponse.
 * Le départ d'un autre joueur pendant `MRWHITE_GUESS` est enregistré sans
 * calcul de victoire : Mr. White garde sa devinette, le calcul a lieu après.
 * Une manche déjà terminée n'est pas touchée.
 */
export function resolveDeparture(
  phase: UndercoverPhase,
  roles: readonly {
    playerId: string;
    role: UndercoverRoleName;
    eliminated: boolean;
  }[],
  leaverId: string,
): DepartureOutcome {
  const leaverRole = roles.find((r) => r.playerId === leaverId);
  if (!leaverRole || phase === UndercoverPhase.ROUND_RESULTS) {
    return {
      hadRole: leaverRole !== undefined,
      markEliminated: false,
      winner: null,
      nextPhase: null,
    };
  }

  // Pendant la devinette de Mr. White, le départ d'un autre joueur est enregistré
  // mais la victoire n'est pas calculée : Mr. White garde sa devinette, et le
  // calcul habituel (devinette puis effectifs, départ compris) a lieu ensuite.
  if (
    phase === UndercoverPhase.MRWHITE_GUESS &&
    leaverRole.role !== 'MRWHITE'
  ) {
    return {
      hadRole: true,
      markEliminated: !leaverRole.eliminated,
      winner: null,
      nextPhase: null,
    };
  }

  const afterDeparture = roles.map((r) =>
    r.playerId === leaverId ? { ...r, eliminated: true } : r,
  );
  const winner = checkWinner(afterDeparture);
  const guessAbandoned =
    phase === UndercoverPhase.MRWHITE_GUESS && leaverRole.role === 'MRWHITE';

  let nextPhase: UndercoverPhase | null = null;
  if (winner) {
    nextPhase = UndercoverPhase.ROUND_RESULTS;
  } else if (guessAbandoned) {
    nextPhase = UndercoverPhase.DESCRIPTION;
  }
  return {
    hadRole: true,
    markEliminated: !leaverRole.eliminated,
    winner,
    nextPhase,
  };
}

// ---------------------------------------------------------------------------
// Validité d'un vote
// ---------------------------------------------------------------------------

/**
 * Un vote n'est recevable que pendant la phase VOTE, d'un joueur de la manche
 * encore en jeu (ni éliminé, ni parti), pour un autre joueur lui aussi en jeu.
 * Renvoie le motif du refus, ou `null` si le vote est valide.
 */
export function checkVoteAllowed(
  phase: UndercoverPhase,
  roles: readonly {
    playerId: string;
    eliminated: boolean;
    departed?: boolean;
  }[],
  voterId: string,
  votedPlayerId: string,
): string | null {
  if (phase !== UndercoverPhase.VOTE) {
    return "Ce n'est pas la phase de vote";
  }
  const inPlay = (id: string) =>
    roles.some((r) => r.playerId === id && !r.eliminated && !r.departed);
  if (!inPlay(voterId)) {
    return 'Vous ne pouvez pas voter : vous êtes éliminé ou hors de la manche';
  }
  if (voterId === votedPlayerId) {
    return 'Vous ne pouvez pas voter pour vous-même';
  }
  if (!inPlay(votedPlayerId)) {
    return "Ce joueur n'est pas un suspect possible";
  }
  return null;
}

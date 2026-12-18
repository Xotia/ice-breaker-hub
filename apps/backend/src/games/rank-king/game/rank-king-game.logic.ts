// Règles pures de Rank King : aucune dépendance NestJS / TypeORM, aléa
// injectable. `RankKingGameService` orchestre la persistance et délègue ici.

/** Source d'aléa injectable (compatible `Math.random`). */
export type RandomFn = () => number;

/** Mélange (copie) — Fisher-Yates. */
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

/** Nombre de manches par défaut : un tour de table, plafonné à 6. */
export function defaultRoundCount(playerCount: number): number {
  return Math.min(playerCount, 6);
}

/**
 * Roi de la manche : le joueur qui l'a été le moins souvent, et à égalité le
 * premier arrivé. Chacun l'est donc une fois avant que quiconque le soit deux.
 * `players` est dans l'ordre d'arrivée.
 */
export function pickKing(
  players: readonly string[],
  kingHistory: readonly string[],
): string {
  if (players.length === 0) {
    throw new Error('pickKing: aucun joueur');
  }
  const counts = new Map<string, number>();
  for (const id of kingHistory) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  let king = players[0];
  for (const id of players) {
    if ((counts.get(id) ?? 0) < (counts.get(king) ?? 0)) {
      king = id;
    }
  }
  return king;
}

/** Thème (index) jamais tiré dans la partie. */
export function pickTheme(
  themeCount: number,
  usedThemeIds: readonly number[],
  rng: RandomFn = Math.random,
): number {
  const used = new Set(usedThemeIds);
  const available: number[] = [];
  for (let id = 0; id < themeCount; id++) {
    if (!used.has(id)) {
      available.push(id);
    }
  }
  if (available.length === 0) {
    throw new Error('Tous les thèmes ont déjà été joués');
  }
  return available[Math.floor(rng() * available.length)];
}

/** Nombre de propositions de thème proposées au vote (le vrai + les leurres). */
export const OPTION_COUNT = 4;

/**
 * Les propositions du vote : le vrai thème et 3 leurres tirés parmi les autres,
 * dans un ordre mélangé. `correctIndex` ne quitte jamais le serveur.
 */
export function buildOptions(
  themeId: number,
  themeCount: number,
  rng: RandomFn = Math.random,
): { optionIds: number[]; correctIndex: number } {
  const decoyPool: number[] = [];
  for (let id = 0; id < themeCount; id++) {
    if (id !== themeId) {
      decoyPool.push(id);
    }
  }
  if (decoyPool.length < OPTION_COUNT - 1) {
    throw new Error('Pas assez de thèmes pour fournir des leurres');
  }
  const decoys = shuffle(decoyPool, rng).slice(0, OPTION_COUNT - 1);
  const optionIds = shuffle([themeId, ...decoys], rng);
  return { optionIds, correctIndex: optionIds.indexOf(themeId) };
}

/**
 * Classement du Roi accepté si, une fois écartés les joueurs partis entre-temps,
 * il couvre chaque autre joueur présent exactement une fois. Renvoie le
 * classement nettoyé, ou `null` s'il est invalide.
 */
export function validateRanking(
  expectedPlayerIds: readonly string[],
  submitted: unknown,
): string[] | null {
  if (!Array.isArray(submitted)) {
    return null;
  }
  const expected = new Set(expectedPlayerIds);
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const id of submitted) {
    if (typeof id !== 'string') {
      return null;
    }
    if (!expected.has(id)) {
      continue; // parti depuis l'affichage du classement
    }
    if (seen.has(id)) {
      return null;
    }
    seen.add(id);
    cleaned.push(id);
  }
  return cleaned.length === expected.size ? cleaned : null;
}

/** Choix valide : un entier de 0 à OPTION_COUNT - 1. */
export function isValidOptionIndex(
  optionIndex: unknown,
): optionIndex is number {
  return (
    typeof optionIndex === 'number' &&
    Number.isInteger(optionIndex) &&
    optionIndex >= 0 &&
    optionIndex < OPTION_COUNT
  );
}

/** Le vote est terminé quand chaque votant attendu a voté (et qu'il y en a au moins un). */
export function isVoteComplete(
  expectedVoterIds: readonly string[],
  votes: Readonly<Record<string, number>>,
): boolean {
  return (
    expectedVoterIds.length > 0 &&
    expectedVoterIds.every((id) => votes[id] !== undefined)
  );
}

export const POINTS_PER_CORRECT_GUESS = 2;
export const KING_POINTS_PER_CORRECT_GUESS = 1;

export interface RoundScoring {
  correctPlayerIds: string[];
  /** Points gagnés pendant la manche, par joueur (seuls les gagnants y figurent). */
  gains: Record<string, number>;
}

/**
 * Score d'une manche : +2 par joueur ayant trouvé le thème ; le Roi marque +1
 * par joueur ayant trouvé, jamais plus que le nombre de devineurs.
 * Un vote du Roi ou d'un joueur hors `voterIds` n'est pas compté.
 */
export function scoreRound(
  kingId: string,
  voterIds: readonly string[],
  votes: Readonly<Record<string, number>>,
  correctIndex: number,
): RoundScoring {
  const eligible = new Set(voterIds.filter((id) => id !== kingId));
  const correctPlayerIds = [...eligible].filter(
    (id) => votes[id] === correctIndex,
  );
  const gains: Record<string, number> = {};
  for (const id of correctPlayerIds) {
    gains[id] = POINTS_PER_CORRECT_GUESS;
  }
  if (correctPlayerIds.length > 0) {
    gains[kingId] = Math.min(
      correctPlayerIds.length * KING_POINTS_PER_CORRECT_GUESS,
      correctPlayerIds.length,
    );
  }
  return { correctPlayerIds, gains };
}

/** Ajoute les gains d'une manche aux scores cumulés (copie). */
export function addGains(
  scores: Readonly<Record<string, number>>,
  gains: Readonly<Record<string, number>>,
): Record<string, number> {
  const next = { ...scores };
  for (const [id, points] of Object.entries(gains)) {
    next[id] = (next[id] ?? 0) + points;
  }
  return next;
}

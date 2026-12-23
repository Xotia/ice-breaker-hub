// Règles pures du jeu Spyfall — aucune dépendance NestJS / TypeORM.
//
// Tout ce qui est ici est déterministe (à source d'aléa près, injectable via `rng`)
// et sans effet de bord, afin d'être testable unitairement sans base de données.
// Le `SpyfallGameService` orchestre la persistance et délègue les décisions ici.

import { SpyfallPhase, type ISpyfallLocation } from '@spyfall/shared';

/** Source d'aléa injectable (compatible `Math.random`). */
export type RandomFn = () => number;

/** Attribution de rôle calculée pour un joueur d'une manche. */
export interface RoleAssignment {
  playerId: string;
  isImposter: boolean;
  /** Activité unique tirée du lieu ; `null` pour l'imposteur. */
  activity: string | null;
}

/** Variation de points à appliquer à un joueur. */
export interface ScoreDelta {
  playerId: string;
  delta: number;
}

/** Résultat de la résolution d'un vote. */
export interface VoteResolution {
  /** Joueur accusé (majorité stricte), ou `null` en cas d'égalité / absence de votes. */
  accusedPlayerId: string | null;
  /** `true` si l'accusé est bien un imposteur. */
  accusedIsImposter: boolean;
  /** Points à créditer suite au vote. */
  scoreDeltas: ScoreDelta[];
}

// ---------------------------------------------------------------------------
// Helpers d'aléa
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

/**
 * Tire un lieu qui n'a pas encore été joué dans la partie. Une fois tous les
 * lieux joués, le tirage repart de la liste complète, en écartant seulement le
 * dernier lieu joué pour ne pas l'enchaîner deux fois.
 */
export function pickUnusedLocation<T extends { name: string }>(
  locations: readonly T[],
  playedNames: readonly string[],
  rng: RandomFn = Math.random,
): T {
  const played = new Set(playedNames);
  const unused = locations.filter((l) => !played.has(l.name));
  if (unused.length > 0) {
    return pickRandom(unused, rng);
  }
  const last = playedNames[playedNames.length - 1];
  const others = locations.filter((l) => l.name !== last);
  return pickRandom(others.length > 0 ? others : locations, rng);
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
 * Distribue les rôles d'une manche :
 * - un seul imposteur tiré au hasard (v1) ;
 * - chaque innocent reçoit une activité **unique** du lieu (pas de doublon).
 *
 * @throws si le lieu ne propose pas assez d'activités distinctes pour les innocents.
 */
export function assignRoles(
  playerIds: readonly string[],
  location: ISpyfallLocation,
  rng: RandomFn = Math.random,
): RoleAssignment[] {
  if (playerIds.length < 2) {
    throw new Error(
      'assignRoles: au moins 2 joueurs requis (1 imposteur + 1 innocent)',
    );
  }

  const innocentCount = playerIds.length - 1;
  const uniqueActivities = [...new Set(location.activities)];
  if (uniqueActivities.length < innocentCount) {
    throw new Error(
      `assignRoles: le lieu "${location.name}" ne propose que ${uniqueActivities.length} ` +
        `activités distinctes pour ${innocentCount} innocents`,
    );
  }

  const imposterIndex = Math.floor(rng() * playerIds.length);
  const activityPool = shuffle(uniqueActivities, rng);

  let activityCursor = 0;
  return playerIds.map((playerId, index) => {
    const isImposter = index === imposterIndex;
    return {
      playerId,
      isImposter,
      activity: isImposter ? null : activityPool[activityCursor++],
    };
  });
}

// ---------------------------------------------------------------------------
// Résolution du vote & scoring
// ---------------------------------------------------------------------------

/**
 * Détermine l'accusé à partir des votes : le joueur ayant la majorité **stricte**.
 * En cas d'égalité au sommet ou d'absence de votes, aucun accusé (`null`).
 */
export function tallyVotes(votes: readonly { votedPlayerId: string }[]): {
  accusedPlayerId: string | null;
  counts: Record<string, number>;
} {
  const counts: Record<string, number> = {};
  for (const vote of votes) {
    counts[vote.votedPlayerId] = (counts[vote.votedPlayerId] ?? 0) + 1;
  }

  let accusedPlayerId: string | null = null;
  let bestCount = 0;
  let tie = false;
  for (const [playerId, count] of Object.entries(counts)) {
    if (count > bestCount) {
      bestCount = count;
      accusedPlayerId = playerId;
      tie = false;
    } else if (count === bestCount) {
      tie = true;
    }
  }

  return { accusedPlayerId: tie ? null : accusedPlayerId, counts };
}

/**
 * Résout un vote et calcule les points :
 * - **imposteur découvert** (l'imposteur est le joueur explicitement désigné par le
 *   vote) → chaque innocent +1 ;
 * - **imposteur non découvert** (tout autre cas : innocent accusé à tort, égalité au
 *   sommet, ou aucun vote) → chaque imposteur +1.
 *
 * Le modèle des règles est binaire (« imposteur découvert ou non ») : l'imposteur ne
 * perd que s'il est nommément désigné ; ne pas le démasquer suffit à lui donner le point.
 * `accusedPlayerId` peut rester `null` (égalité / aucun vote) pour l'affichage, sans
 * changer le fait que l'imposteur marque alors le point.
 */
export function resolveVote(
  votes: readonly { votedPlayerId: string }[],
  roles: readonly { playerId: string; isImposter: boolean }[],
): VoteResolution {
  const { accusedPlayerId } = tallyVotes(votes);
  const imposters = roles.filter((r) => r.isImposter);
  const innocents = roles.filter((r) => !r.isImposter);

  const accusedIsImposter =
    accusedPlayerId !== null &&
    imposters.some((r) => r.playerId === accusedPlayerId);

  const scoreDeltas: ScoreDelta[] = accusedIsImposter
    ? innocents.map((r) => ({ playerId: r.playerId, delta: 1 }))
    : imposters.map((r) => ({ playerId: r.playerId, delta: 1 }));

  return { accusedPlayerId, accusedIsImposter, scoreDeltas };
}

/**
 * Règle « jusqu'à trouver l'imposteur » : il gagne quand il ne reste que lui et
 * au plus un innocent, ni éliminé ni parti.
 */
export function isImposterAlone(
  roles: readonly { playerId: string; isImposter: boolean }[],
  presentIds: ReadonlySet<string>,
  eliminatedIds: readonly string[],
): boolean {
  const innocentsLeft = roles.filter(
    (r) =>
      !r.isImposter &&
      presentIds.has(r.playerId) &&
      !eliminatedIds.includes(r.playerId),
  );
  return innocentsLeft.length <= 1;
}

/** Normalise un nom de lieu pour une comparaison tolérante (casse / espaces). */
function normalizeLocation(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/**
 * Calcule les points du bonus imposteur :
 * si la devinette correspond au lieu réel, chaque imposteur gagne +1.
 */
export function resolveBonusGuess(
  guessedLocation: string,
  actualLocation: string,
  roles: readonly { playerId: string; isImposter: boolean }[],
): { correct: boolean; scoreDeltas: ScoreDelta[] } {
  const correct =
    normalizeLocation(guessedLocation) === normalizeLocation(actualLocation);
  const scoreDeltas = correct
    ? roles
        .filter((r) => r.isImposter)
        .map((r) => ({ playerId: r.playerId, delta: 1 }))
    : [];
  return { correct, scoreDeltas };
}

// ---------------------------------------------------------------------------
// Départs en pleine manche (décision 0002, étape 3 bis)
// ---------------------------------------------------------------------------

/** Conséquence d'un départ définitif sur la manche en cours. */
export type DepartureEffect =
  /** Rien à changer à la phase (innocent parti, ou manche déjà révélée). */
  | 'none'
  /** L'imposteur part avant la fin du vote : manche annulée, sans points. */
  | 'cancel-round'
  /** L'imposteur part pendant sa devinette : manche close, sans point bonus. */
  | 'skip-bonus'
  /** Un innocent part et il n'en reste qu'un : l'imposteur gagne la manche. */
  | 'imposter-wins';

/**
 * Décide de l'effet du départ d'un joueur qui a un rôle dans la manche. Un
 * innocent parti ne change pas la phase : ses votes, émis ou reçus, sont retirés
 * à part.
 */
export function departureEffect(
  phase: SpyfallPhase,
  isImposter: boolean,
): DepartureEffect {
  if (!isImposter) {
    return 'none';
  }
  switch (phase) {
    case SpyfallPhase.ROLE_REVEAL:
    case SpyfallPhase.DISCUSSION:
    case SpyfallPhase.VOTE:
      return 'cancel-round';
    case SpyfallPhase.BONUS_GUESS:
      return 'skip-bonus';
    default:
      return 'none';
  }
}

/**
 * Le vote est complet quand chaque votant attendu a voté. Votants attendus : les
 * joueurs qui ont un rôle dans la manche, toujours inscrits et connectés. Sans
 * votant attendu, le vote n'est pas complet (personne n'est là pour le clore).
 */
export function isVoteComplete(
  voterIds: readonly string[],
  expectedVoterIds: readonly string[],
): boolean {
  if (expectedVoterIds.length === 0) {
    return false;
  }
  const voted = new Set(voterIds);
  return expectedVoterIds.every((id) => voted.has(id));
}

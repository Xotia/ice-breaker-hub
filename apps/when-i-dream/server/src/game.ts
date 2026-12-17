/**
 * In-memory per-room round state (step 04 — role assignment & draw; step 06 adds Day phase
 * & scoring).
 *
 * Deliberately separate from the `Room` type: role assignments and the
 * drawn dream word are secret per-player information and must never be
 * broadcast or stored on the publicly-shared Room object.
 */
import type {
  ActionAck,
  CardSide,
  DayState,
  ResolvedCard,
  Room,
  RoleAssignment,
  RoomError,
  SpiritRoleId,
} from "@when-i-dream/shared";
import { MIN_PLAYERS } from "@when-i-dream/shared";
import { config } from "./config.js";
import { drawDreamCard, getSpiritDistribution } from "./content.js";
import { computeRoundScores } from "./scoring.js";


interface GameState {
  dreamerOrder: string[];
  assignments: Map<string, RoleAssignment>;
  usedDreamCardIds: Set<string>;
  /** Table order of non-dreamer players for the current round (every one of them holds a
   *  spirit role — see startRound). */
  spiritOrder: string[];
  activeSpiritIndex: number;
  /** The word drawn for the current round's active (not yet resolved) dream element. */
  activeDreamWord: string;
  /** Every dream card resolved so far this round, in resolution order. */
  resolvedCards: ResolvedCard[];
}

/** Result of resolveActiveCard (and the passWord/markWordFound/markWordWrong callers built on
 *  top of it): on success, may carry the freshly-drawn word to re-notify spirits with privately
 *  (see index.ts's NIGHT_PASS/NIGHT_MARK_FOUND/NIGHT_MARK_WRONG handlers), when the round isn't
 *  over yet. */
export type GuessResult =
  { ok: true; updatedAssignments?: Map<string, RoleAssignment> } | RoomError;

const games = new Map<string, GameState>();
const nightTimers = new Map<string, NodeJS.Timeout>();

/** Dreamer order filtered to players not currently "left" — recomputed live (not stored) so
 *  a mid-game departure removes them from future rounds without disturbing rounds already
 *  played. See docs/steps/08-polish.md #2. */
function activeDreamerIds(room: Room, dreamerOrder: string[]): string[] {
  return dreamerOrder.filter((id) => {
    const player = room.players.find((p) => p.id === id);
    return player !== undefined && player.connection !== "left";
  });
}

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j] as T, shuffled[i] as T];
  }
  return shuffled;
}

/**
 * Starts tracking a new game for this room. The Dreamer order is fixed as
 * the room's player join order — the first player to join becomes the
 * first Dreamer. This is a free choice (RULES.md leaves the first Dreamer
 * "désigné arbitrairement"); using join order avoids an extra UI step.
 */
export function initGame(room: Room): void {
  games.set(room.code, {
    dreamerOrder: room.players.map((p) => p.id),
    assignments: new Map(),
    usedDreamCardIds: new Set(),
    spiritOrder: [],
    activeSpiritIndex: 0,
    activeDreamWord: "",
    resolvedCards: [],
  });
}

/**
 * Assigns roles for `room.round`: picks the Dreamer, deals the shuffled
 * spirit roles to every other player, and draws this round's dream word.
 * Mutates the room's public fields (dreamerId, readyPlayerIds) and returns
 * the private per-player assignments (never store these on `room`).
 */
export function startRound(room: Room): Map<string, RoleAssignment> {
  const gameState = games.get(room.code);
  if (!gameState) {
    throw new Error(`startRound called before initGame for room ${room.code}.`);
  }

  // Reconnection policy (docs/steps/08-polish.md #2): a player who has been definitively
  // "left" (grace expired mid-game) is skipped in the Dreamer order and excluded from the
  // active player pool for spirit distribution — the seat is kept (never spliced), but they
  // no longer take a turn. Recomputed live so it naturally excludes anyone who left since
  // gameState.dreamerOrder was first built at initGame.
  const activeDreamerOrder = activeDreamerIds(room, gameState.dreamerOrder);
  const dreamerId = activeDreamerOrder[room.round - 1];
  if (!dreamerId) {
    throw new Error(`No dreamer defined for round ${room.round} in room ${room.code}.`);
  }
  room.dreamerId = dreamerId;
  room.readyPlayerIds = [];
  room.night = null;
  room.day = null;
  clearNightTimer(room.code);

  const activePlayers = room.players.filter((p) => p.connection !== "left");
  const distribution = getSpiritDistribution(activePlayers.length);
  const spiritDeck: SpiritRoleId[] = [
    ...Array<SpiritRoleId>(distribution.fairy).fill("fairy"),
    ...Array<SpiritRoleId>(distribution.boogeyman).fill("boogeyman"),
    ...Array<SpiritRoleId>(distribution.sandman).fill("sandman"),
  ];
  const shuffledDeck = shuffle(spiritDeck);

  const dreamCard = drawDreamCard(gameState.usedDreamCardIds);
  gameState.usedDreamCardIds.add(dreamCard.id);

  const assignments = new Map<string, RoleAssignment>();
  assignments.set(dreamerId, { role: "dreamer" });

  const otherPlayers = activePlayers.filter((p) => p.id !== dreamerId);
  otherPlayers.forEach((player, index) => {
    const spiritRole = shuffledDeck[index];
    if (!spiritRole) {
      // Nth card is deliberately left undealt (see spirit-cards.json).
      return;
    }
    assignments.set(player.id, { role: spiritRole, dreamWord: dreamCard.word });
  });

  gameState.assignments = assignments;
  gameState.spiritOrder = otherPlayers.map((p) => p.id);
  gameState.activeSpiritIndex = 0;
  gameState.activeDreamWord = dreamCard.word;
  gameState.resolvedCards = [];
  return assignments;
}

/** Marks a player as ready for the current round (idempotent). */
export function markReady(room: Room, playerId: string): void {
  if (!room.readyPlayerIds.includes(playerId)) {
    room.readyPlayerIds.push(playerId);
  }
}

/**
 * Starts the 2-minute Night phase: the server is the sole authority on time, broadcasting
 * only `endsAt` for clients to derive their own synchronized countdown from. Dream cards are
 * drawn in a chain — see resolveActiveCard, used by passWord/markWordFound/markWordWrong —
 * until the hourglass runs out, at which point finalizeNight lands any still-pending card côté
 * Croquemitaine.
 */
export function startNight(room: Room, onExpire: () => void): void {
  const gameState = games.get(room.code);
  const firstSpirit = gameState?.spiritOrder[0];
  if (!gameState || !firstSpirit) {
    throw new Error(`startNight called without a valid spirit order for room ${room.code}.`);
  }

  room.night = {
    endsAt: Date.now() + config.nightDurationMs,
    activeSpiritId: firstSpirit,
    resolvedCards: [],
    ended: false,
  };

  const timer = setTimeout(() => {
    if (room.night && !room.night.ended) {
      finalizeNight(room, onExpire, true);
    }
  }, config.nightDurationMs);
  nightTimers.set(room.code, timer);
}

/**
 * Ends the Night phase: optionally lands the currently-drawn (not yet resolved) card côté
 * Croquemitaine — used only when the hourglass itself expires mid-card — then builds `room.day`
 * from every card resolved this round and clears the pending auto-expiry timer.
 */
function finalizeNight(room: Room, onExpire: () => void, resolvePendingCard: boolean): void {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) {
    return;
  }

  if (resolvePendingCard) {
    const pending: ResolvedCard = { word: gameState.activeDreamWord, side: "boogeyman" };
    gameState.resolvedCards.push(pending);
    room.night.resolvedCards.push(pending);
  }

  room.night.ended = true;
  room.day = buildDayState(gameState);
  clearNightTimer(room.code);
  onExpire();
}

function buildDayState(gameState: GameState): DayState {
  const revealedRoles: Record<string, RoleAssignment> = {};
  for (const [playerId, assignment] of gameState.assignments) {
    revealedRoles[playerId] = assignment;
  }
  const fairyWords = gameState.resolvedCards
    .filter((card) => card.side === "fairy")
    .map((card) => card.word);

  return { revealedRoles, fairyWords, scored: false, roundScores: null };
}

/**
 * Resolves the current active dream card to the given side, draws a fresh card if the round
 * isn't over, and rebuilds every non-dreamer's private assignment with the new word. Shared by
 * `passWord` (côté Croquemitaine, word abandoned), `markWordFound` (côté Fée, spoken answer
 * confirmed correct) and `markWordWrong` (côté Croquemitaine, spoken answer confirmed wrong).
 * If the hourglass has already run out, this ends the Night phase immediately instead of
 * drawing a new card. Callers are responsible for any turn-rotation on top of this.
 */
function resolveActiveCard(room: Room, gameState: GameState, side: CardSide): GuessResult {
  if (!room.night) {
    return { error: "La phase de Nuit n'est pas en cours." };
  }

  const resolved: ResolvedCard = { word: gameState.activeDreamWord, side };
  gameState.resolvedCards.push(resolved);
  room.night.resolvedCards.push(resolved);

  if (Date.now() >= room.night.endsAt) {
    // The card was already resolved above — don't land a second (nonexistent) pending card.
    finalizeNight(room, () => {}, false);
    return { ok: true };
  }

  const dreamCard = drawDreamCard(gameState.usedDreamCardIds);
  gameState.usedDreamCardIds.add(dreamCard.id);
  gameState.activeDreamWord = dreamCard.word;

  const updatedAssignments = new Map<string, RoleAssignment>();
  for (const [spiritPlayerId, assignment] of gameState.assignments) {
    if (assignment.role === "dreamer") continue;
    const updated: RoleAssignment = { role: assignment.role, dreamWord: dreamCard.word };
    gameState.assignments.set(spiritPlayerId, updated);
    updatedAssignments.set(spiritPlayerId, updated);
  }

  return { ok: true, updatedAssignments };
}

/**
 * Advances the "tour d'indice" to the next spirit — the word is considered abandoned unfound,
 * so (unlike before) this also resolves the current dream card côté Croquemitaine and draws a
 * fresh one via `resolveActiveCard`, in addition to rotating the turn. Still gated to the
 * currently active spirit only.
 */
export function passWord(room: Room, playerId: string): GuessResult {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) {
    return { error: "La phase de Nuit n'est pas en cours." };
  }
  if (playerId !== room.night.activeSpiritId) {
    return { error: "Ce n'est pas ton tour." };
  }

  const result = resolveActiveCard(room, gameState, "boogeyman");
  if ("error" in result) {
    return result;
  }

  // Night may have just ended inside resolveActiveCard (hourglass expired) — only rotate the
  // turn if it's still open.
  if (room.night && !room.night.ended) {
    gameState.activeSpiritIndex =
      (gameState.activeSpiritIndex + 1) % gameState.spiritOrder.length;
    const nextSpirit = gameState.spiritOrder[gameState.activeSpiritIndex];
    if (!nextSpirit) {
      return { error: "Aucun esprit suivant." };
    }
    room.night.activeSpiritId = nextSpirit;
  }

  return result;
}

/**
 * Any non-dreamer spirit reports that the blindfolded Rêveur just spoke the correct answer out
 * loud. Resolves the current dream card côté Fée via `resolveActiveCard`. Does not rotate the
 * "tour d'indice" — that's independent of who reports the outcome.
 */
export function markWordFound(room: Room, playerId: string): GuessResult {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) {
    return { error: "La phase de Nuit n'est pas en cours." };
  }
  if (playerId === room.dreamerId) {
    return { error: "Le Rêveur ne peut pas signaler sa propre réponse." };
  }
  return resolveActiveCard(room, gameState, "fairy");
}

/**
 * Any non-dreamer spirit reports that the blindfolded Rêveur just spoke a wrong answer out
 * loud. Resolves the current dream card côté Croquemitaine via `resolveActiveCard`. Does not
 * rotate the "tour d'indice".
 */
export function markWordWrong(room: Room, playerId: string): GuessResult {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) {
    return { error: "La phase de Nuit n'est pas en cours." };
  }
  if (playerId === room.dreamerId) {
    return { error: "Le Rêveur ne peut pas signaler sa propre réponse." };
  }
  return resolveActiveCard(room, gameState, "boogeyman");
}

/**
 * The Rêveur submits the recount: how many côté-Fée words they cited out loud while telling
 * their dream. Computes every player's round score (see scoring.ts) and applies it to
 * `room.scores`.
 */
export function submitRecount(room: Room, playerId: string, citedCount: number): ActionAck {
  const gameState = games.get(room.code);
  if (!gameState || !room.day) {
    return { error: "La phase de Jour n'est pas en cours." };
  }
  if (playerId !== room.dreamerId) {
    return { error: "Seul le Rêveur peut valider le récit." };
  }
  if (room.day.scored) {
    return { error: "Le score de cette manche a déjà été calculé." };
  }

  const { fairyWords } = room.day;
  if (!Number.isInteger(citedCount) || citedCount < 0 || citedCount > fairyWords.length) {
    return { error: "Le nombre de mots cités est invalide." };
  }
  const allRecounted = fairyWords.length > 0 && citedCount === fairyWords.length;
  const fairyCount = gameState.resolvedCards.filter((card) => card.side === "fairy").length;
  const boogeymanCount = gameState.resolvedCards.filter((card) => card.side === "boogeyman").length;

  const roundScores = computeRoundScores(
    gameState.assignments,
    fairyCount,
    boogeymanCount,
    allRecounted,
  );

  for (const [scoredPlayerId, breakdown] of Object.entries(roundScores)) {
    room.scores[scoredPlayerId] = (room.scores[scoredPlayerId] ?? 0) + breakdown.total;
  }

  room.day.scored = true;
  room.day.roundScores = roundScores;
  return { ok: true };
}

/**
 * Moves the room on to the next round: bumps `room.round` and re-runs startRound, unless every
 * player has already been Dreamer once — in that case the game ends and this returns null
 * instead (see RULES.md "Fin de partie": one round per player, no round beyond that).
 */
export function advanceRound(room: Room): Map<string, RoleAssignment> | null {
  const gameState = games.get(room.code);
  const activeDreamerCount = gameState ? activeDreamerIds(room, gameState.dreamerOrder).length : 0;
  const activePlayerCount = room.players.filter((p) => p.connection !== "left").length;

  if (room.round + 1 > activeDreamerCount || activePlayerCount < MIN_PLAYERS) {
    room.status = "finished";
    room.dreamerId = null;
    room.night = null;
    room.day = null;
    clearNightTimer(room.code);
    return null;
  }

  room.round += 1;
  return startRound(room);
}

/**
 * Resets a finished room for a rematch with the same players: scores back to zero, fresh
 * Dreamer rotation from round 1. Room membership (players/host) is untouched.
 */
export function rematchGame(room: Room): Map<string, RoleAssignment> {
  room.scores = {};
  room.status = "in-progress";
  room.round = 1;
  initGame(room);
  return startRound(room);
}

/** This player's current role assignment for the room's in-progress game, or null if there
 *  is no active game or no assignment for them (e.g. an undealt Nth spirit card). Used by
 *  SESSION_RESUME to hand a resuming client their role back. */
export function getAssignment(code: string, playerId: string): RoleAssignment | null {
  const gameState = games.get(code);
  if (!gameState) return null;
  return gameState.assignments.get(playerId) ?? null;
}

/**
 * Reconnection policy (docs/steps/08-polish.md #2): grace protects the seat, not turn
 * control. If the disconnecting player was the active spirit, immediately hand the "tour
 * d'indice" to the next "online" spirit — a free pass, no penalty, turn control never waits
 * on a grace period. No-op if the player wasn't the active spirit, or no spirit has an
 * "online" teammate to hand off to (leaves activeSpiritId as-is).
 */
export function skipActiveSpirit(room: Room, playerId: string): void {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) return;
  if (room.night.activeSpiritId !== playerId) return;

  const order = gameState.spiritOrder;
  if (order.length === 0) return;

  let index = gameState.activeSpiritIndex;
  for (let i = 0; i < order.length; i++) {
    index = (index + 1) % order.length;
    const candidateId = order[index];
    const candidate = candidateId ? room.players.find((p) => p.id === candidateId) : undefined;
    if (candidate && candidate.connection === "online") {
      gameState.activeSpiritIndex = index;
      room.night.activeSpiritId = candidate.id;
      return;
    }
  }
  // No "online" spirit to hand off to — leave activeSpiritId pointing at the disconnected
  // player; they'll get it back for free once they resume.
}

/**
 * Auto-unsticks a round when the Dreamer's grace period expires mid-Day without them having
 * submitted a recount: submits a recount of 0 cited words on their behalf. Verified against
 * computeRoundScores (scoring.ts): `allRecounted` requires `fairyWords.length > 0 &&
 * citedCount === fairyWords.length`, so `citedCount = 0` only ever satisfies that when
 * fairyWords is itself empty — in which case the dreamer bonus is gated off separately by
 * `fairyCount > 0` anyway. A forced 0-count recount can never award a false bonus.
 */
export function forceEmptyRecount(room: Room): void {
  if (!room.day || room.day.scored || !room.dreamerId) return;
  submitRecount(room, room.dreamerId, 0);
}

/** PLAYER_READY / start-game gate (docs/steps/08-polish.md #2): fires when every "online"
 *  player is ready AND no player is "reconnecting" — a player mid-grace-period shouldn't be
 *  silently skipped into a round they never saw. */
export function isReadyToStartNight(room: Room): boolean {
  const onlinePlayers = room.players.filter((p) => p.connection === "online");
  if (onlinePlayers.length === 0) return false;
  if (room.players.some((p) => p.connection === "reconnecting")) return false;
  return onlinePlayers.every((p) => room.readyPlayerIds.includes(p.id));
}

/** Clears any pending Night auto-expiry timer for a room, so it never fires into stale state. */
export function clearNightTimer(code: string): void {
  const timer = nightTimers.get(code);
  if (timer) {
    clearTimeout(timer);
    nightTimers.delete(code);
  }
}

export function endGame(code: string): void {
  clearNightTimer(code);
  games.delete(code);
}

/** Test/diagnostic helper — not used in production code paths. */
export function clearAllGames(): void {
  for (const code of nightTimers.keys()) {
    clearNightTimer(code);
  }
  games.clear();
}

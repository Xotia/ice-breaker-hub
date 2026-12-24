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
  Decision,
  DayState,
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
  /** Players who already started a round as Dreamer. */
  dreamedIds: Set<string>;
  /** The word drawn for the current round's active (not yet resolved) dream element. */
  activeDreamWord: string;
  /** Every dream card judged so far this round, in order. */
  resolvedCards: { word: string; side: CardSide; decision: Decision }[];
}

/** Result of resolveActiveCard (and the passWord/markWordFound/markWordWrong callers built on
 *  top of it): on success, may carry the freshly-drawn word to re-notify spirits with privately
 *  (see index.ts's NIGHT_PASS/NIGHT_MARK_FOUND/NIGHT_MARK_WRONG handlers), when the round isn't
 *  over yet. */
export type GuessResult =
  { ok: true; updatedAssignments?: Map<string, RoleAssignment> } | RoomError;

const games = new Map<string, GameState>();
const nightTimers = new Map<string, NodeJS.Timeout>();
/** Never reset: an action from a previous round or game cannot match the current word. */
let wordCounter = 0;

/** Next player, in table order, who has not dreamed yet and has not left. */
function nextDreamerId(room: Room, game: GameState): string | undefined {
  return game.dreamerOrder.find(
    (id) => !game.dreamedIds.has(id) && connectionOf(room, id) !== "left",
  );
}

function connectionOf(room: Room, playerId: string) {
  return room.players.find((p) => p.id === playerId)?.connection ?? "left";
}

/** First spirit of the round after `afterId`, in table order: an online one, otherwise one
 *  who may still come back. The arbiter of a round is the one following the Dreamer. */
function nextArbiterId(room: Room, game: GameState, afterId: string | null): string | null {
  const order = game.dreamerOrder;
  const start = order.indexOf(afterId ?? "");
  const spirits = order
    .map((_, i) => order[(start + 1 + i) % order.length]!)
    .filter((id) => id !== room.dreamerId && game.assignments.has(id));
  return (
    spirits.find((id) => connectionOf(room, id) === "online") ??
    spirits.find((id) => connectionOf(room, id) !== "left") ??
    null
  );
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
 * Starts tracking a new game for this room. The Dreamer order is the room's
 * player join order, looping, from a first Dreamer drawn at random among the
 * players still there (`random` is only overridden by tests).
 */
export function initGame(room: Room, random: () => number = Math.random): void {
  const ids = room.players.map((p) => p.id);
  const present = ids.filter((id) => connectionOf(room, id) !== "left");
  const first = present[Math.floor(random() * present.length)];
  const start = first === undefined ? 0 : ids.indexOf(first);
  games.set(room.code, {
    dreamerOrder: [...ids.slice(start), ...ids.slice(0, start)],
    assignments: new Map(),
    usedDreamCardIds: new Set(),
    dreamedIds: new Set(),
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
  const dreamerId = nextDreamerId(room, gameState);
  if (!dreamerId) {
    throw new Error(`No dreamer defined for round ${room.round} in room ${room.code}.`);
  }
  gameState.dreamedIds.add(dreamerId);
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
  gameState.activeDreamWord = dreamCard.word;
  gameState.resolvedCards = [];
  room.arbiterId = nextArbiterId(room, gameState, dreamerId);
  return assignments;
}

/** Marks a player as ready for the current round (idempotent). */
export function markReady(room: Room, playerId: string): void {
  if (!room.readyPlayerIds.includes(playerId)) {
    room.readyPlayerIds.push(playerId);
  }
}

/**
 * Starts the Night phase (length chosen in the lobby): the server is the sole authority on time, broadcasting
 * only `endsAt` for clients to derive their own synchronized countdown from. Dream cards are
 * drawn in a chain — see resolveWord, used by passWord/markWordFound/markWordWrong —
 * until the hourglass runs out. The card still pending then counts for nobody.
 */
export function startNight(room: Room, onExpire: () => void): void {
  if (!games.has(room.code)) {
    throw new Error(`startNight called before initGame for room ${room.code}.`);
  }

  const durationMs = config.forcedNightMs ?? room.nightSeconds * 1000;
  room.night = {
    endsAt: Date.now() + durationMs,
    wordNumber: ++wordCounter,
    resolvedCards: [],
    ended: false,
  };

  const timer = setTimeout(() => {
    if (room.night && !room.night.ended) {
      finalizeNight(room, onExpire);
    }
  }, durationMs);
  nightTimers.set(room.code, timer);
}

/**
 * Ends the Night phase when the hourglass expires: builds `room.day` from the cards judged this
 * round and clears the pending auto-expiry timer.
 */
function finalizeNight(room: Room, onExpire: () => void): void {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) {
    return;
  }

  room.night.ended = true;
  room.day = buildDayState(gameState);
  clearNightTimer(room.code);
  onExpire();
}

function buildDayState(gameState: GameState): DayState {
  const revealedRoles: DayState["revealedRoles"] = {};
  for (const [playerId, assignment] of gameState.assignments) {
    revealedRoles[playerId] = assignment.role;
  }
  const fairyWords = gameState.resolvedCards
    .filter((card) => card.side === "fairy")
    .map((card) => card.word);

  return {
    revealedRoles,
    fairyWords,
    checkedIndexes: [],
    cancelled: false,
    scored: false,
    roundScores: null,
  };
}

/**
 * The three night actions. Only the arbiter may act, and only on the current word: a double
 * or late tap carries an old number and is ignored, as is a tap received once the hourglass
 * has run out. Records the decision, then draws the next word, with the same arbiter.
 */
function resolveWord(
  room: Room,
  playerId: string,
  wordNumber: number,
  decision: Decision,
): GuessResult {
  const gameState = games.get(room.code);
  if (!gameState || !room.night || room.night.ended) {
    return { error: "La phase de Nuit n'est pas en cours." };
  }
  if (wordNumber !== room.night.wordNumber) {
    return { ok: true };
  }
  if (playerId !== room.arbiterId) {
    return { error: "Seul l'arbitre peut faire cela." };
  }
  // The expiry timer, due now, ends the night.
  if (Date.now() >= room.night.endsAt) {
    return { ok: true };
  }

  const side: CardSide = decision === "found" ? "fairy" : "boogeyman";
  gameState.resolvedCards.push({ word: gameState.activeDreamWord, side, decision });
  room.night.resolvedCards.push({ side });

  const dreamCard = drawDreamCard(gameState.usedDreamCardIds);
  gameState.usedDreamCardIds.add(dreamCard.id);
  gameState.activeDreamWord = dreamCard.word;
  room.night.wordNumber = ++wordCounter;

  const updatedAssignments = new Map<string, RoleAssignment>();
  for (const [spiritPlayerId, assignment] of gameState.assignments) {
    if (assignment.role === "dreamer") continue;
    const updated: RoleAssignment = { role: assignment.role, dreamWord: dreamCard.word };
    gameState.assignments.set(spiritPlayerId, updated);
    updatedAssignments.set(spiritPlayerId, updated);
  }

  return { ok: true, updatedAssignments };
}

/** « Passer le mot » : the word goes côté Croquemitaine and another one is drawn. */
export function passWord(room: Room, playerId: string, wordNumber: number): GuessResult {
  return resolveWord(room, playerId, wordNumber, "pass");
}

export function markWordFound(room: Room, playerId: string, wordNumber: number): GuessResult {
  return resolveWord(room, playerId, wordNumber, "found");
}

export function markWordWrong(room: Room, playerId: string, wordNumber: number): GuessResult {
  return resolveWord(room, playerId, wordNumber, "wrong");
}

/** The arbiter ticks (or unticks) a word cited by the Dreamer. */
export function setWordChecked(
  room: Room,
  playerId: string,
  index: number,
  checked: boolean,
): ActionAck {
  if (!room.day || room.day.scored) {
    return { error: "Aucun récit en cours." };
  }
  if (playerId !== room.arbiterId) {
    return { error: "Seul l'arbitre peut cocher les mots." };
  }
  if (!Number.isInteger(index) || index < 0 || index >= room.day.fairyWords.length) {
    return { error: "Ce mot n'existe pas." };
  }
  const others = room.day.checkedIndexes.filter((i) => i !== index);
  room.day.checkedIndexes = checked ? [...others, index] : others;
  return { ok: true };
}

/** The arbiter validates the recount: scores are computed from the ticked words. */
export function submitRecount(room: Room, playerId: string): ActionAck {
  if (!room.day) {
    return { error: "La phase de Jour n'est pas en cours." };
  }
  if (playerId !== room.arbiterId) {
    return { error: "Seul l'arbitre peut valider le récit." };
  }
  if (room.day.scored) {
    return { error: "Le score de cette manche a déjà été calculé." };
  }
  scoreRound(room);
  return { ok: true };
}

function scoreRound(room: Room): void {
  const gameState = games.get(room.code);
  if (!gameState || !room.day) return;
  const { fairyWords, checkedIndexes } = room.day;
  const allRecounted = fairyWords.length > 0 && checkedIndexes.length === fairyWords.length;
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
}

/** The Dreamer quit before the end of the night: the round stops there, without points. */
export function cancelRound(room: Room): void {
  const gameState = games.get(room.code);
  if (!gameState || room.day) return;
  clearNightTimer(room.code);
  room.night = {
    endsAt: Date.now(),
    wordNumber: room.night?.wordNumber ?? 0,
    resolvedCards: room.night?.resolvedCards ?? [],
    ended: true,
  };
  room.day = { ...buildDayState(gameState), cancelled: true, scored: true, roundScores: {} };
}

/**
 * Called after every change of the room (including departures and disconnections), so that no
 * round waits for someone who is not there: hands the arbitration to the next online spirit,
 * who keeps it until the end of the round (unless they drop too),
 * starts the night once everyone present is ready, and scores a recount nobody can validate.
 */
export function settleRound(room: Room, onNightExpire: () => void): void {
  const gameState = games.get(room.code);
  if (!gameState || room.status !== "in-progress") return;

  if (!room.day?.scored) {
    const current = room.arbiterId;
    if (!current || connectionOf(room, current) !== "online") {
      const next = nextArbiterId(room, gameState, current ?? room.dreamerId);
      // Nobody online: the absent arbiter keeps the role, unless they are gone for good.
      if (!current || connectionOf(room, current) === "left") room.arbiterId = next;
      else if (next && connectionOf(room, next) === "online") room.arbiterId = next;
    }
  }
  if (!room.night && isReadyToStartNight(room)) {
    startNight(room, onNightExpire);
  }
  if (room.day && !room.day.scored && !room.arbiterId) {
    scoreRound(room);
  }
}

/** What one player may receive: the Dreamer gets no word until the round is scored. */
export function viewFor(room: Room, playerId: string): Room {
  return withTimeLeft(secretsFor(room, playerId), Date.now());
}

/** Adds the time left to each deadline: a client counts from reception, never from its clock. */
function withTimeLeft(room: Room, now: number): Room {
  const left = (end: number) => Math.max(0, end - now);
  return {
    ...room,
    players: room.players.map((p) =>
      p.graceEndsAt === null ? p : { ...p, graceRemainingMs: left(p.graceEndsAt) },
    ),
    night: room.night && { ...room.night, remainingMs: left(room.night.endsAt) },
  };
}

function secretsFor(room: Room, playerId: string): Room {
  const gameState = games.get(room.code);
  if (!gameState || !room.night) return room;
  const role = gameState.assignments.get(playerId)?.role;
  const isSpirit = playerId !== room.dreamerId && role !== undefined && role !== "dreamer";
  if (isSpirit || room.day?.scored) {
    const history = gameState.resolvedCards.map(({ word, decision }) => ({ word, decision }));
    return { ...room, history };
  }
  if (playerId !== room.dreamerId || !room.day) return room;
  return { ...room, day: { ...room.day, fairyWords: [], checkedIndexes: [] } };
}

/**
 * The host asks for the next round. Refused until the current one is scored, so that a double
 * tap cannot skip a Dreamer: the second request finds the new round, not scored yet.
 */
export function requestNextRound(
  room: Room,
  playerId: string,
): { error: string } | { assignments: Map<string, RoleAssignment> | null } {
  if (!room.players.find((p) => p.id === playerId)?.isHost) {
    return { error: "Seul l'hôte peut passer à la manche suivante." };
  }
  if (room.status !== "in-progress" || !room.day?.scored) {
    return { error: "La manche n'est pas terminée." };
  }
  return { assignments: advanceRound(room) };
}

/**
 * Moves the room on to the next round, unless every present player has already been Dreamer or
 * fewer than MIN_PLAYERS remain — the game then ends and this returns null (see RULES.md "Fin
 * de partie").
 */
export function advanceRound(room: Room): Map<string, RoleAssignment> | null {
  const gameState = games.get(room.code);
  const activePlayerCount = room.players.filter((p) => p.connection !== "left").length;

  if (!gameState || !nextDreamerId(room, gameState) || activePlayerCount < MIN_PLAYERS) {
    room.status = "finished";
    room.dreamerId = null;
    room.arbiterId = null;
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
export function rematchGame(
  room: Room,
  random: () => number = Math.random,
): Map<string, RoleAssignment> {
  room.scores = {};
  room.status = "in-progress";
  room.round = 1;
  initGame(room, random);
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

/** PLAYER_READY / start-game gate (docs/steps/08-polish.md #2): fires when every "online"
 *  player of the round is ready AND none is "reconnecting" — a player mid-grace-period
 *  shouldn't be silently skipped into a round they never saw. A player back without a role
 *  has nothing to be ready for. */
export function isReadyToStartNight(room: Room): boolean {
  const assignments = games.get(room.code)?.assignments;
  const players = room.players.filter((p) => assignments?.has(p.id));
  const onlinePlayers = players.filter((p) => p.connection === "online");
  if (onlinePlayers.length === 0) return false;
  if (players.some((p) => p.connection === "reconnecting")) return false;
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

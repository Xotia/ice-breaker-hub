/**
 * Shared domain types between apps/web and apps/server.
 *
 * Scaffolding only (step 02) — no game logic here yet. Full role/card/scoring
 * types land in later steps (see ROADMAP.md).
 */

/** Whether a player's socket is currently attached, in grace period after a drop, or gone
 *  for good. See docs/steps/08-polish.md objective #2 for the full reconnection policy. */
export type PlayerConnection = "online" | "reconnecting" | "left";

export interface Player {
  /** Stable identity, decoupled from socket.id (a new socket on reconnect keeps this id). */
  id: string;
  name: string;
  isHost: boolean;
  connection: PlayerConnection;
  /** Epoch ms when the reconnection grace period ends; non-null only while "reconnecting". */
  graceEndsAt: number | null;
  /** Added to each copy sent: time left in the grace period (ms). Clients count from
   *  reception, never from the phone's clock. */
  graceRemainingMs?: number;
}

export type RoomStatus = "lobby" | "in-progress" | "finished";

export interface Room {
  id: string;
  code: string;
  status: RoomStatus;
  players: Player[];
  /** Length of each night in seconds, chosen by the host in the lobby; kept for a rematch. */
  nightSeconds: number;
  /** Current Dreamer's player id, or null in the lobby. Public: everyone sees who dreams. */
  dreamerId: string | null;
  /** 0 in the lobby, 1 once the first round has started. */
  round: number;
  /** Ids of players who pressed "Prêt" for the current round. */
  readyPlayerIds: string[];
  /** The only spirit who validates the words, for the whole round: the one following the Dreamer
   *  (or a replacement). After the night, ticks the words cited. Null when no spirit is left. */
  arbiterId: string | null;
  /** Night phase state for the current round, or null before it has started. */
  night: NightState | null;
  /** Day phase state for the current round, or null before Night has finished. */
  day: DayState | null;
  /** Cumulative score per player id, persisting across rounds for the whole game. */
  scores: Record<string, number>;
  /** Words judged by the arbiter this round, oldest first. Secret: never stored on the shared
   *  room, only added to the copy sent to a player allowed to read it — this round's spirits
   *  from the night on, everyone once the round is scored. */
  history?: JudgedWord[];
}

/** What the arbiter pressed for a word: « Trouvé », « Mauvaise réponse » or « Passé ». */
export type Decision = "found" | "wrong" | "pass";

export interface JudgedWord {
  word: string;
  decision: Decision;
}

/** Which side of the board a resolved dream card has landed on. */
export type CardSide = "fairy" | "boogeyman";

/** A dream card resolved during the Night phase. Its word stays on the server: this state is
 *  broadcast, and the Dreamer must not receive the words. */
export interface ResolvedCard {
  side: CardSide;
}

/**
 * Public night-phase state, broadcast as part of Room. Nothing here is secret — the dream
 * word itself stays in the private RoleAssignment sent to spirits only.
 *
 * A round draws as many dream cards in a row as the hourglass allows (RULES.md: "ce cycle
 * ... se répète jusqu'à épuisement du sablier"), hence resolvedCards accumulates every
 * card resolved so far this round instead of a single cardResult.
 */
export interface NightState {
  /** Server timestamp (ms epoch) when the night hourglass ends. Server use only: a phone's
   *  clock may be wrong. */
  endsAt: number;
  /** Added to each copy sent: time left (ms). Clients count from reception. */
  remainingMs?: number;
  /** Number of the current word, unique on the server. Every night action carries it, so a
   *  double or late tap cannot resolve the next word. */
  wordNumber: number;
  /** Every dream card resolved so far this round, in resolution order. */
  resolvedCards: ResolvedCard[];
  /** True once the round's hourglass has run out and no more cards will be drawn. */
  ended: boolean;
}

/**
 * Public day-phase state, broadcast as part of Room once the Night's hourglass has run out.
 */
export interface DayState {
  /** Every player's role for this round, revealed to everyone once Night ends. */
  revealedRoles: Record<string, RoleAssignment["role"]>;
  /** Words of the cards resolved côté Fée this round — the arbiter's checklist. Sent empty to
   *  the Dreamer until the round is scored. */
  fairyWords: string[];
  /** Positions in fairyWords ticked by the arbiter (a word can appear twice). Sent empty to
   *  the Dreamer until the round is scored. */
  checkedIndexes: number[];
  /** True when the Dreamer quit before the end of the night: no points this round. */
  cancelled: boolean;
  /** True once the recount is validated and roundScores has been computed. */
  scored: boolean;
  /** Per-player score breakdown for this round, or null until scored. */
  roundScores: Record<string, RoundScoreBreakdown> | null;
}

/** Per-player score breakdown for a single round, computed server-side from spirit-cards.json. */
export interface RoundScoreBreakdown {
  role: RoleAssignment["role"];
  fairyCount: number;
  boogeymanCount: number;
  basePoints: number;
  bonusPoints: number;
  total: number;
  bonusApplied: boolean;
}

/** Player count bounds enforced when starting a game (see docs/rules/RULES.md). */
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;

/** Longest nickname, in UTF-16 units: what `maxLength` counts on the input. */
export const MAX_NAME_LENGTH = 20;

/** Night lengths the host may choose, in seconds. 2 minutes is the official hourglass. */
export const NIGHT_SECONDS_CHOICES = [60, 90, 120, 180] as const;
export const DEFAULT_NIGHT_SECONDS = 120;

/** "1 min", "1 min 30", "2 min"… */
export function formatNightSeconds(seconds: number): string {
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest}` : ""}`;
}

/** Reconnection grace windows (see docs/steps/08-polish.md objective #2): shorter in the
 *  lobby (nothing at stake yet) than mid-game (protects the seat, not turn control). */
export const DISCONNECT_GRACE_LOBBY_MS = 20_000;
export const DISCONNECT_GRACE_GAME_MS = 60_000;
/** How long an empty room (zero "online" players) is kept around before being deleted. */
export const EMPTY_ROOM_TTL_MS = 300_000;

/**
 * Final ranking for a finished game: every player sorted by cumulative score (descending),
 * plus the ids of every player tied at the top score. Per RULES.md there is no tie-break —
 * all players at the max score are joint winners.
 */
export interface GameRanking {
  ranking: Player[];
  winnerIds: string[];
}

/** Computes the final ranking and joint-winner set from a room's cumulative scores. */
export function computeGameRanking(room: Room): GameRanking {
  const ranking = [...room.players].sort(
    (a, b) => (room.scores[b.id] ?? 0) - (room.scores[a.id] ?? 0),
  );
  const topScore = ranking.length > 0 ? (room.scores[ranking[0]!.id] ?? 0) : 0;
  const winnerIds = ranking
    .filter((player) => (room.scores[player.id] ?? 0) === topScore)
    .map((player) => player.id);
  return { ranking, winnerIds };
}

/**
 * Skeleton only — the full role catalog (Marchand de Sable, Songe, etc.)
 * is defined starting at step 04 (docs/steps/04-roles-and-draw.md).
 */
export interface SpiritRole {
  id: string;
  name: string;
}

/** Non-dreamer Esprit roles (see docs/rules/data/spirit-cards.json). */
export type SpiritRoleId = "fairy" | "boogeyman" | "sandman";

/**
 * A player's role for the current round. Non-dreamer roles carry the word
 * drawn for this round's dream element — this must NEVER be broadcast to
 * the whole room, only sent privately to the player it belongs to.
 */
export type RoleAssignment = { role: "dreamer" } | { role: SpiritRoleId; dreamWord: string };

/** Socket.io event names shared between client and server. */
export const SOCKET_EVENTS = {
  PING: "ping",
  PONG: "pong",
  ROOM_CREATE: "room:create",
  ROOM_JOIN: "room:join",
  ROOM_LEAVE: "room:leave",
  ROOM_START: "room:start",
  /** Client -> server, ack-based, host-only, lobby only: choose the night length. */
  ROOM_SET_NIGHT: "room:set-night",
  ROOM_STATE: "room:state",
  /** Server -> client only, sent privately via io.to(playerId), never broadcast. */
  ROLE_ASSIGNED: "role:assigned",
  PLAYER_READY: "player:ready",
  NIGHT_PASS: "night:pass",
  NIGHT_MARK_FOUND: "night:mark-found",
  NIGHT_MARK_WRONG: "night:mark-wrong",
  DAY_CHECK: "day:check",
  DAY_RECOUNT_SUBMIT: "day:recount-submit",
  ROOM_NEXT_ROUND: "room:next-round",
  ROOM_REMATCH: "room:rematch",
  /** Client -> server, ack-based: resume an existing session (page reload, reconnect) using
   *  the secret token stashed client-side. */
  SESSION_RESUME: "session:resume",
  /** Server -> client, no payload: another socket resumed this player's session (e.g. the
   *  same room opened in a second tab) — this socket is about to be disconnected. */
  SESSION_SUPERSEDED: "session:superseded",
  /** Client -> server, ack-based, host-only: instantly expire a non-"online" player's grace
   *  period instead of waiting it out. */
  ROOM_FORCE_DROP: "room:force-drop",
} as const;

/** Generic error shape returned in acks when a room operation fails. */
export interface RoomError {
  error: string;
}

/** Client -> server: create a new room. Emitted with the host's chosen name. */
export interface RoomCreatePayload {
  name: string;
}

/** Client -> server: join an existing room by its short code. */
export interface RoomJoinPayload {
  code: string;
  name: string;
}

/** Ack payload shared by create/join: either the room plus this player's identity (the public
 *  `playerId` and the SECRET `sessionToken` — never a field of Player/Room, both broadcast
 *  wholesale — see docs/steps/08-polish.md objective #2), or an error. */
export type RoomAck = { room: Room; playerId: string; sessionToken: string } | RoomError;

/** Why a `SESSION_RESUME` attempt failed. */
export type ResumeFailure = "unknown-session" | "room-closed";

/** Client -> server: resume a session using the secret token from a previous create/join/resume. */
export interface SessionResumePayload {
  token: string;
}

/** Server -> client: either the resumed room/identity/role, or a reason resume failed. */
export type SessionResumeAck =
  | { room: Room; playerId: string; role: RoleAssignment | null }
  | { error: string; reason: ResumeFailure };

/** Client -> server, host only: night length, one of NIGHT_SECONDS_CHOICES. */
export interface SetNightPayload {
  seconds: number;
}

/** Client -> server, host-only: force-expire a non-"online" player's grace period. */
export interface ForceDropPayload {
  playerId: string;
}

/** Ack payload for leave/start: no room needed on success, just an optional error. */
export type ActionAck = { ok: true } | RoomError;

/** Server -> client: broadcast to every socket in the room after any change. */
export type RoomStatePayload = Room;

/** Server -> client: this player's role for the current round, sent privately. */
export type RoleAssignedPayload = RoleAssignment;

/** Client -> server, arbiter only: the three night actions. */
export interface NightActionPayload {
  wordNumber: number;
}

/** Client -> server, arbiter only: tick or untick one word of the recount. */
export interface DayCheckPayload {
  index: number;
  checked: boolean;
}

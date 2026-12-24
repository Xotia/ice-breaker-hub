/**
 * In-memory room manager (step 03 — lobby & room formation; step 08 adds robust
 * reconnection — see docs/steps/08-polish.md objective #2).
 *
 * Player identity (`playerId`) is decoupled from socket identity: a new socket on
 * reconnect keeps the same `playerId`. Two module-private maps track the runtime
 * wiring between sockets and rooms/players; neither is broadcast to clients:
 * - `sessions`: secret session token -> { code, playerId }, used to resume a session
 *   after a full page reload / new socket. Returned to the client only once, on
 *   create/join/resume, and stashed in localStorage there.
 * - `socketIndex`: current socket.id -> { code, playerId }, replaces the old
 *   O(rooms×players) scan to find a room by socket id.
 */
import { randomUUID } from "node:crypto";
import {
  DISCONNECT_GRACE_GAME_MS,
  DEFAULT_NIGHT_SECONDS,
  DISCONNECT_GRACE_LOBBY_MS,
  EMPTY_ROOM_TTL_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NIGHT_SECONDS_CHOICES,
  type Player,
  type ResumeFailure,
  type Room,
} from "@when-i-dream/shared";
import { cancelRound, clearAllGames, endGame } from "./game.js";

// Unambiguous charset: no 0/O or 1/I confusion when read aloud/shared.
const CODE_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

const rooms = new Map<string, Room>();
const sessions = new Map<string /* token */, { code: string; playerId: string }>();
const socketIndex = new Map<string /* socketId */, { code: string; playerId: string }>();
/** Timestamp (ms) a room first had zero "online" players, for the EMPTY_ROOM_TTL_MS sweep. */
const emptySince = new Map<string, number>();

function generateCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_CHARSET[Math.floor(Math.random() * CODE_CHARSET.length)];
  }
  return code;
}

function generateUniqueCode(): string {
  let code = generateCode();
  while (rooms.has(code)) {
    code = generateCode();
  }
  return code;
}

function graceMsFor(room: Room): number {
  return room.status === "lobby" ? DISCONNECT_GRACE_LOBBY_MS : DISCONNECT_GRACE_GAME_MS;
}

function findRoomByPlayerId(playerId: string): Room | undefined {
  for (const room of rooms.values()) {
    if (room.players.some((p) => p.id === playerId)) {
      return room;
    }
  }
  return undefined;
}

/** Removes every session token and socket binding for a player — used on full removal
 *  (explicit leave, lobby grace expiry). NOT called when a player merely transitions to
 *  "left" mid-game, since resume is still allowed from that state. */
function purgePlayerSessions(playerId: string): void {
  for (const [token, entry] of sessions) {
    if (entry.playerId === playerId) sessions.delete(token);
  }
  for (const [socketId, entry] of socketIndex) {
    if (entry.playerId === playerId) socketIndex.delete(socketId);
  }
}

/** Deletes a room outright: ends its game state, purges every session/socket binding tied
 *  to it. Used by the empty-room TTL sweep. */
function deleteRoom(code: string): void {
  const room = rooms.get(code);
  endGame(code);
  rooms.delete(code);
  emptySince.delete(code);
  if (room) {
    for (const player of room.players) {
      purgePlayerSessions(player.id);
    }
  }
}

export function createRoom(hostName: string): { room: Room; player: Player; token: string } {
  const code = generateUniqueCode();
  const host: Player = {
    id: randomUUID(),
    name: hostName,
    isHost: true,
    connection: "online",
    graceEndsAt: null,
  };
  const room: Room = {
    id: randomUUID(),
    code,
    status: "lobby",
    players: [host],
    nightSeconds: DEFAULT_NIGHT_SECONDS,
    dreamerId: null,
    arbiterId: null,
    round: 0,
    readyPlayerIds: [],
    night: null,
    day: null,
    scores: {},
  };
  rooms.set(code, room);
  const token = randomUUID();
  sessions.set(token, { code, playerId: host.id });
  return { room, player: host, token };
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code);
}

export function joinRoom(
  code: string,
  name: string,
): { room: Room; player: Player; token: string } | { error: string } {
  const room = rooms.get(code.toUpperCase());
  if (!room) {
    return { error: "Cette partie n'existe pas." };
  }
  if (room.status !== "lobby") {
    return { error: "Cette partie a déjà commencé." };
  }
  const player: Player = {
    id: randomUUID(),
    name,
    isHost: false,
    connection: "online",
    graceEndsAt: null,
  };
  room.players.push(player);
  const token = randomUUID();
  sessions.set(token, { code: room.code, playerId: player.id });
  return { room, player, token };
}

/** Binds a live socket to a (room, player) pair — call on every (re)connection, alongside
 *  `socket.join(room.code)` and `socket.join(playerId)`. */
export function bindSocket(socketId: string, code: string, playerId: string): void {
  socketIndex.set(socketId, { code, playerId });
}

export function unbindSocket(socketId: string): void {
  socketIndex.delete(socketId);
}

/** Room + playerId currently bound to this socket, if any. Replaces the old
 *  findRoomBySocketId O(rooms×players) scan via `socketIndex`. */
export function findSession(socketId: string): { room: Room; playerId: string } | undefined {
  const entry = socketIndex.get(socketId);
  if (!entry) return undefined;
  const room = rooms.get(entry.code);
  if (!room) return undefined;
  return { room, playerId: entry.playerId };
}

/** There is always a host among the players who have not left, an online one if possible. */
function ensureHost(room: Room): void {
  if (room.players.some((p) => p.isHost && p.connection !== "left")) return;
  const host =
    room.players.find((p) => p.connection === "online") ??
    room.players.find((p) => p.connection !== "left");
  if (!host) return;
  for (const player of room.players) player.isHost = player === host;
}

/**
 * Explicit « Quitter ». Mid-game, the seat stays (scores and table order) but the session is
 * dropped; if the Dreamer quits during the night, the round is cancelled. Elsewhere the player
 * is removed.
 */
export function quitRoom(playerId: string): Room | undefined {
  const room = findRoomByPlayerId(playerId);
  if (!room || room.status !== "in-progress") return removePlayer(playerId);
  const player = room.players.find((p) => p.id === playerId)!;
  purgePlayerSessions(playerId);
  applyInGameLeft(room, player);
  if (room.dreamerId === playerId) cancelRound(room);
  return room;
}

/**
 * Resumes a session by secret token on a (possibly new) socket: rebinds socketIndex, sets
 * the player back to "online" with no pending grace. If another socket is already bound to
 * that player (e.g. the room open in a second tab), it is unbound here and its id returned
 * so the caller can emit SESSION_SUPERSEDED to it and disconnect it — one active socket per
 * player.
 */
export function resumeSession(
  token: string,
  socketId: string,
): { room: Room; player: Player; supersededSocketId: string | null } | { reason: ResumeFailure } {
  const entry = sessions.get(token);
  if (!entry) {
    return { reason: "unknown-session" };
  }
  const room = rooms.get(entry.code);
  if (!room) {
    return { reason: "room-closed" };
  }
  const player = room.players.find((p) => p.id === entry.playerId);
  if (!player) {
    return { reason: "room-closed" };
  }

  let supersededSocketId: string | null = null;
  for (const [existingSocketId, existingEntry] of socketIndex) {
    if (existingEntry.playerId === entry.playerId && existingSocketId !== socketId) {
      supersededSocketId = existingSocketId;
      socketIndex.delete(existingSocketId);
    }
  }

  // Le joueur que ce socket représentait jusqu'ici est coupé, sinon il resterait « en ligne ».
  const previous = socketIndex.get(socketId);
  if (previous && previous.playerId !== entry.playerId) markDisconnected(socketId);

  bindSocket(socketId, room.code, entry.playerId);
  player.connection = "online";
  player.graceEndsAt = null;
  ensureHost(room);
  emptySince.delete(room.code);

  return { room, player, supersededSocketId };
}

/**
 * Removes a player outright (explicit leave, or lobby grace expiry): splices them out,
 * purges their session/socket bindings, promotes the next player to host if needed, and
 * deletes the room if it's now empty. Unlike a mid-game "left" transition, this never
 * leaves a seat behind — safe because nothing about round order/indices depends on a
 * lobby-only player yet.
 */
export function removePlayer(playerId: string): Room | undefined {
  const room = findRoomByPlayerId(playerId);
  if (!room) return undefined;

  const removedIndex = room.players.findIndex((p) => p.id === playerId);
  const removedPlayer = room.players[removedIndex];
  if (removedIndex === -1 || !removedPlayer) return undefined;

  purgePlayerSessions(playerId);

  room.players.splice(removedIndex, 1);

  if (room.players.length === 0) {
    deleteRoom(room.code);
    return undefined;
  }

  ensureHost(room);

  return room;
}

/** Applies the "grace expired mid-game" transition (see docs/steps/08-polish.md's grace
 *  policy table): keeps the seat (never splices mid-game — would shift order-array
 *  indices) and promotes a new host if needed. Session tokens are deliberately NOT purged
 *  here: a "left" player is still allowed to resume later. */
function applyInGameLeft(room: Room, player: Player): void {
  player.connection = "left";
  player.graceEndsAt = null;
  ensureHost(room);
}

/** Marks a socket's player as disconnected: starts the reconnection grace period without
 *  removing them. Returns the room and playerId so the caller can also handle turn-control
 *  (skipActiveSpirit) and broadcast, if it wants. */
export function markDisconnected(socketId: string): { room: Room; playerId: string } | undefined {
  const entry = socketIndex.get(socketId);
  if (!entry) return undefined;
  socketIndex.delete(socketId);

  const room = rooms.get(entry.code);
  if (!room) return undefined;
  const player = room.players.find((p) => p.id === entry.playerId);
  if (!player) return undefined;

  player.connection = "reconnecting";
  player.graceEndsAt = Date.now() + graceMsFor(room);
  return { room, playerId: player.id };
}

/** Host-only escape hatch: instantly expires a non-"online" player's grace period instead
 *  of waiting it out. No-op-safe if called on an "online" player — callers should reject
 *  that case before calling (see index.ts's ROOM_FORCE_DROP handler). */
export function forceDropPlayer(room: Room, playerId: string): Room | undefined {
  if (room.status === "lobby") {
    return removePlayer(playerId);
  }
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return room;
  applyInGameLeft(room, player);
  return room;
}

/**
 * Pure periodic sweep (no io dependency — callers broadcast whatever this returns): expires
 * every player whose grace period has run out (lobby -> full removal, in-game -> "left"),
 * and deletes rooms that have had zero "online" players for EMPTY_ROOM_TTL_MS.
 */
export function sweepRooms(
  now: number,
  onExpired: (room: Room, playerId: string) => void = () => {},
): { room: Room; deleted: boolean }[] {
  const changed: { room: Room; deleted: boolean }[] = [];

  for (const room of [...rooms.values()]) {
    let roomStillExists = true;
    let roomChanged = false;

    for (const player of [...room.players]) {
      if (player.connection !== "reconnecting" || player.graceEndsAt === null) continue;
      if (now < player.graceEndsAt) continue;
      onExpired(room, player.id);

      if (room.status === "lobby") {
        const updated = removePlayer(player.id);
        roomChanged = true;
        if (!updated) {
          roomStillExists = false;
          break;
        }
      } else {
        applyInGameLeft(room, player);
        roomChanged = true;
      }
    }

    if (!roomStillExists) {
      changed.push({ room, deleted: true });
      continue;
    }
    if (roomChanged) {
      changed.push({ room, deleted: false });
    }

    const onlineCount = room.players.filter((p) => p.connection === "online").length;
    if (onlineCount === 0) {
      const since = emptySince.get(room.code);
      if (since === undefined) {
        emptySince.set(room.code, now);
      } else if (now - since >= EMPTY_ROOM_TTL_MS) {
        deleteRoom(room.code);
        changed.push({ room, deleted: true });
      }
    } else {
      emptySince.delete(room.code);
    }
  }

  return changed;
}

/** Host only, and only in the lobby: the length stays the same for the whole game. */
export function setNightSeconds(
  room: Room,
  playerId: string,
  seconds: unknown,
): { ok: true } | { error: string } {
  if (!room.players.find((p) => p.id === playerId)?.isHost) {
    return { error: "Seul l'hôte peut régler la durée de la nuit." };
  }
  if (room.status !== "lobby") {
    return { error: "La durée se règle en salle d'attente." };
  }
  if (!(NIGHT_SECONDS_CHOICES as readonly unknown[]).includes(seconds)) {
    return { error: "Durée de nuit non proposée." };
  }
  room.nightSeconds = seconds as number;
  return { ok: true };
}

export function startRoom(code: string): Room | { error: string } {
  const room = rooms.get(code);
  if (!room) {
    return { error: "Cette partie n'existe pas." };
  }
  if (room.players.length < MIN_PLAYERS || room.players.length > MAX_PLAYERS) {
    return {
      error: `Il faut entre ${MIN_PLAYERS} et ${MAX_PLAYERS} joueurs pour démarrer (actuellement ${room.players.length}).`,
    };
  }
  room.status = "in-progress";
  return room;
}

/** Test/diagnostic helper — not used in production code paths. */
export function clearAllRooms(): void {
  rooms.clear();
  sessions.clear();
  socketIndex.clear();
  emptySince.clear();
  clearAllGames();
}

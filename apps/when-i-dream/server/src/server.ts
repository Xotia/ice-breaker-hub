import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import {
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MIN_PLAYERS,
  SOCKET_EVENTS,
  type ActionAck,
  type DayCheckPayload,
  type ForceDropPayload,
  type NightActionPayload,
  type Room,
  type RoomAck,
  type RoomCreatePayload,
  type RoomJoinPayload,
  type SetNightPayload,
  type SessionResumeAck,
  type SessionResumePayload,
} from "@when-i-dream/shared";
import {
  bindSocket,
  createRoom,
  findSession,
  forceDropPlayer,
  joinRoom,
  markDisconnected,
  quitRoom,
  resumeSession,
  setNightSeconds,
  startRoom,
  sweepRooms,
  unbindSocket,
} from "./rooms.js";
import {
  getAssignment,
  initGame,
  markReady,
  markWordFound,
  markWordWrong,
  passWord,
  rematchGame,
  requestNextRound,
  settleRound,
  setWordChecked,
  startRound,
  submitRecount,
  viewFor,
} from "./game.js";

/** Une entrée du journal ; le hub y ajoute le jeu et la met en forme. */
export interface JournalEntry {
  level: "info" | "erreur";
  code?: string;
  event: string;
  playerId?: string;
  error?: unknown;
}

export type Journal = (entry: JournalEntry) => void;

/** Hors du hub : le type de l'événement seulement, jamais le message d'une erreur. */
const toConsole: Journal = ({ level, code, event }) =>
  console.log(`${level} when-i-dream ${code ?? "-"} ${event}`);

/**
 * Attache When I Dream à un serveur HTTP existant (celui du hub). Le chemin
 * Socket.IO est propre au jeu pour ne pas se mélanger à ceux des autres jeux.
 */
export function attachWhenIDream(httpServer: HttpServer, journal: Journal = toConsole): void {
  const io = new Server(httpServer, {
    path: "/when-i-dream/socket.io",
    serveClient: false,
    // Les plus gros messages d'un téléphone (jeton, pseudo, code) tiennent en
    // quelques centaines d'octets ; 1 Mo par défaut.
    maxHttpBufferSize: 10_000,
  });

  /** Sent player by player: the Dreamer does not receive what the others do. */
  function broadcastRoomState(room: Room): void {
    settleRound(room, () => broadcastRoomState(room));
    for (const player of room.players) {
      io.to(player.id).emit(SOCKET_EVENTS.ROOM_STATE, viewFor(room, player.id));
    }
  }

  /** Une ligne pour le joueur de cette connexion : jamais de pseudo ni de mot. */
  function note(event: string, session: { room: Room; playerId: string } | undefined): void {
    if (session) {
      journal({ level: "info", code: session.room.code, event, playerId: session.playerId });
    }
  }

  /** Refus d'entrer dans une salle, ou `null`. */
  function entryError(socketId: string, name: string): string | null {
    if (name.length > MAX_NAME_LENGTH) {
      return `Le pseudo est limité à ${MAX_NAME_LENGTH} caractères.`;
    }
    // Sinon la salle précédente garderait un joueur « en ligne » : jamais balayée.
    if (findSession(socketId)) return "Vous êtes déjà dans une partie : quittez-la d'abord.";
    return null;
  }

  io.on("connection", (socket) => {
    // When I Dream tourne dans le processus du hub : une exception dans un
    // gestionnaire (message mal formé, accusé absent) ne doit pas l'arrêter.
    function on<A extends unknown[]>(event: string, handler: (...args: A) => void): void {
      socket.on(event, (...args: unknown[]) => {
        try {
          handler(...(args as A));
        } catch (error) {
          const session = findSession(socket.id);
          journal({
            level: "erreur",
            code: session?.room.code,
            event,
            playerId: session?.playerId,
            error,
          });
          const ack = args.at(-1);
          if (typeof ack === "function") ack({ error: "Action impossible." });
        }
      });
    }

    on(SOCKET_EVENTS.PING, () => {
      socket.emit(SOCKET_EVENTS.PONG);
    });

    on(
      SOCKET_EVENTS.ROOM_CREATE,
      (payload: RoomCreatePayload, ack: (res: RoomAck) => void) => {
        const name = payload?.name?.trim();
        if (!name) {
          ack({ error: "Le pseudo est requis." });
          return;
        }
        const refused = entryError(socket.id, name);
        if (refused) {
          ack({ error: refused });
          return;
        }
        const { room, player, token } = createRoom(name);
        bindSocket(socket.id, room.code, player.id);
        note("connexion", findSession(socket.id));
        void socket.join(room.code);
        void socket.join(player.id);
        ack({ room, playerId: player.id, sessionToken: token });
        broadcastRoomState(room);
      },
    );

    on(SOCKET_EVENTS.ROOM_JOIN, (payload: RoomJoinPayload, ack: (res: RoomAck) => void) => {
      const name = payload?.name?.trim();
      const code = payload?.code?.trim();
      if (!name || !code) {
        ack({ error: "Le pseudo et le code sont requis." });
        return;
      }
      const refused = entryError(socket.id, name);
      if (refused) {
        ack({ error: refused });
        return;
      }
      const result = joinRoom(code, name);
      if ("error" in result) {
        ack(result);
        return;
      }
      const { room, player, token } = result;
      bindSocket(socket.id, room.code, player.id);
      note("connexion", findSession(socket.id));
      void socket.join(room.code);
      void socket.join(player.id);
      ack({ room, playerId: player.id, sessionToken: token });
      broadcastRoomState(room);
    });

    on(
      SOCKET_EVENTS.SESSION_RESUME,
      (payload: SessionResumePayload, ack: (res: SessionResumeAck) => void) => {
        const token = payload?.token;
        if (!token) {
          ack({ error: "Session invalide.", reason: "unknown-session" });
          return;
        }
        const previous = findSession(socket.id);
        const result = resumeSession(token, socket.id);
        if ("reason" in result) {
          ack({ error: "Ta session a expiré.", reason: result.reason });
          return;
        }
        const { room, player, supersededSocketId } = result;
        // Un retour au premier plan rejoue la reprise : une seule ligne par connexion.
        if (!socket.rooms.has(player.id)) note("connexion", findSession(socket.id));
        if (supersededSocketId) {
          const supersededSocket = io.sockets.sockets.get(supersededSocketId);
          if (supersededSocket) {
            supersededSocket.emit(SOCKET_EVENTS.SESSION_SUPERSEDED);
            supersededSocket.disconnect(true);
          }
        }
        // Reprise d'une autre partie sur la même connexion (autre onglet) : quitter l'ancienne.
        if (previous && previous.playerId !== player.id) {
          void socket.leave(previous.room.code);
          void socket.leave(previous.playerId);
          broadcastRoomState(previous.room);
        }
        void socket.join(room.code);
        void socket.join(player.id);
        settleRound(room, () => broadcastRoomState(room));
        const view = viewFor(room, player.id);
        ack({ room: view, playerId: player.id, role: getAssignment(room.code, player.id) });
        broadcastRoomState(room);
      },
    );

    on(SOCKET_EVENTS.ROOM_LEAVE, (ack?: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      unbindSocket(socket.id);
      if (session) {
        note("départ", session);
        const { room, playerId } = session;
        void socket.leave(room.code);
        void socket.leave(playerId);
        const updated = quitRoom(playerId);
        if (updated) {
          broadcastRoomState(updated);
        }
      }
      ack?.({ ok: true });
    });

    on(SOCKET_EVENTS.ROOM_SET_NIGHT, (payload: SetNightPayload, ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = setNightSeconds(room, playerId, payload?.seconds);
      ack(result);
      if ("ok" in result) broadcastRoomState(room);
    });

    on(SOCKET_EVENTS.ROOM_START, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const player = room.players.find((p) => p.id === playerId);
      if (!player?.isHost) {
        ack({ error: "Seul l'hôte peut démarrer la partie." });
        return;
      }
      const result = startRoom(room.code);
      if ("error" in result) {
        ack(result);
        return;
      }
      initGame(result);
      result.round = 1;
      const assignments = startRound(result);

      note("manche", session);
      ack({ ok: true });
      broadcastRoomState(result);
      // Private per-player role assignments — never broadcast to room.code.
      for (const roundPlayer of result.players) {
        io.to(roundPlayer.id).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignments.get(roundPlayer.id));
      }
    });

    on(SOCKET_EVENTS.PLAYER_READY, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      if (room.status !== "in-progress") {
        ack({ error: "La partie n'est pas en cours." });
        return;
      }
      markReady(room, playerId);
      broadcastRoomState(room);
      ack({ ok: true });
    });

    const nightActions = [
      [SOCKET_EVENTS.NIGHT_PASS, passWord],
      [SOCKET_EVENTS.NIGHT_MARK_FOUND, markWordFound],
      [SOCKET_EVENTS.NIGHT_MARK_WRONG, markWordWrong],
    ] as const;
    for (const [event, action] of nightActions) {
      on(event, (payload: NightActionPayload, ack: (res: ActionAck) => void) => {
        const session = findSession(socket.id);
        if (!session) {
          ack({ error: "Vous ne faites partie d'aucune partie." });
          return;
        }
        const { room, playerId } = session;
        const result = action(room, playerId, payload?.wordNumber);
        if ("error" in result) {
          ack(result);
          return;
        }
        ack({ ok: true });
        broadcastRoomState(room);
        // A new dream card was drawn (round not over yet) — re-notify every spirit privately
        // with their updated word, same pattern as ROOM_START above.
        if (result.updatedAssignments) {
          for (const [updatedPlayerId, assignment] of result.updatedAssignments) {
            io.to(updatedPlayerId).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignment);
          }
        }
      });
    }

    on(SOCKET_EVENTS.DAY_CHECK, (payload: DayCheckPayload, ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = setWordChecked(room, playerId, payload?.index ?? -1, payload?.checked === true);
      ack(result);
      if ("ok" in result) broadcastRoomState(room);
    });

    on(SOCKET_EVENTS.DAY_RECOUNT_SUBMIT, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = submitRecount(room, playerId);
      ack(result);
      if ("ok" in result) broadcastRoomState(room);
    });

    on(SOCKET_EVENTS.ROOM_NEXT_ROUND, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = requestNextRound(room, playerId);
      if ("error" in result) {
        ack(result);
        return;
      }
      const { assignments } = result;

      if (assignments) note("manche", session);
      ack({ ok: true });
      broadcastRoomState(room);
      // null means the game just ended — no new round to assign roles for; clients read
      // room.status === "finished" instead.
      if (assignments) {
        // Private per-player role assignments — never broadcast to room.code.
        for (const roundPlayer of room.players) {
          io.to(roundPlayer.id).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignments.get(roundPlayer.id));
        }
      }
    });

    on(SOCKET_EVENTS.ROOM_REMATCH, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const player = room.players.find((p) => p.id === playerId);
      if (!player?.isHost) {
        ack({ error: "Seul l'hôte peut relancer une partie." });
        return;
      }
      const actifs = room.players.filter((p) => p.connection !== "left").length;
      if (room.status !== "finished") {
        ack({ error: "La partie n'est pas terminée." });
        return;
      }
      if (actifs < MIN_PLAYERS || actifs > MAX_PLAYERS) {
        ack({
          error: `Il faut entre ${MIN_PLAYERS} et ${MAX_PLAYERS} joueurs pour rejouer (actuellement ${actifs}).`,
        });
        return;
      }
      const assignments = rematchGame(room);
      note("manche", session);

      ack({ ok: true });
      broadcastRoomState(room);
      // Private per-player role assignments — never broadcast to room.code.
      for (const roundPlayer of room.players) {
        io.to(roundPlayer.id).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignments.get(roundPlayer.id));
      }
    });

    on(
      SOCKET_EVENTS.ROOM_FORCE_DROP,
      (payload: ForceDropPayload, ack: (res: ActionAck) => void) => {
        const session = findSession(socket.id);
        if (!session) {
          ack({ error: "Vous ne faites partie d'aucune partie." });
          return;
        }
        const { room, playerId } = session;
        const requester = room.players.find((p) => p.id === playerId);
        if (!requester?.isHost) {
          ack({ error: "Seul l'hôte peut retirer un joueur." });
          return;
        }
        const target = room.players.find((p) => p.id === payload?.playerId);
        if (!target || target.connection === "online") {
          ack({ error: "Action impossible pour ce joueur." });
          return;
        }
        note("départ", { room, playerId: target.id });
        const updated = forceDropPlayer(room, target.id);
        ack({ ok: true });
        if (updated) {
          broadcastRoomState(updated);
        }
      },
    );

    on("disconnect", () => {
      note("coupure", findSession(socket.id));
      const result = markDisconnected(socket.id);
      if (!result) return;
      broadcastRoomState(result.room);
    });
  });

  // Periodic sweep: expires grace periods, promotes hosts, unsticks stalled rounds, and
  // deletes long-empty rooms (docs/steps/08-polish.md #2). `.unref()` so this timer never
  // keeps the process (or the test runner) alive on its own.
  setInterval(() => {
    try {
      const changes = sweepRooms(Date.now(), (room, playerId) => note("départ", { room, playerId }));
      for (const { room, deleted } of changes) {
        if (!deleted) {
          broadcastRoomState(room);
        }
      }
    } catch (error) {
      journal({ level: "erreur", event: "balayage", error });
    }
  }, 5_000).unref();
}

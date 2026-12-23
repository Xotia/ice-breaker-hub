import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  SOCKET_EVENTS,
  type ActionAck,
  type DayRecountPayload,
  type ForceDropPayload,
  type Room,
  type RoomAck,
  type RoomCreatePayload,
  type RoomJoinPayload,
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
  removePlayer,
  resumeSession,
  startRoom,
  sweepRooms,
  unbindSocket,
} from "./rooms.js";
import {
  advanceRound,
  getAssignment,
  initGame,
  isReadyToStartNight,
  markReady,
  markWordFound,
  markWordWrong,
  passWord,
  rematchGame,
  skipActiveSpirit,
  startNight,
  startRound,
  submitRecount,
} from "./game.js";

/**
 * Attache When I Dream à un serveur HTTP existant (celui du hub). Le chemin
 * Socket.IO est propre au jeu pour ne pas se mélanger à ceux des autres jeux.
 */
export function attachWhenIDream(httpServer: HttpServer): void {
  const io = new Server(httpServer, {
    path: "/when-i-dream/socket.io",
    serveClient: false,
  });

  function broadcastRoomState(room: Room): void {
    io.to(room.code).emit(SOCKET_EVENTS.ROOM_STATE, room);
  }

  io.on("connection", (socket) => {
    // When I Dream tourne dans le processus du hub : une exception dans un
    // gestionnaire (message mal formé, accusé absent) ne doit pas l'arrêter.
    function on<A extends unknown[]>(event: string, handler: (...args: A) => void): void {
      socket.on(event, (...args: unknown[]) => {
        try {
          handler(...(args as A));
        } catch (error) {
          console.error(`[socket] ${event} :`, error);
          const ack = args.at(-1);
          if (typeof ack === "function") ack({ error: "Action impossible." });
        }
      });
    }

    console.log(`[socket] client connected: ${socket.id}`);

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
        const { room, player, token } = createRoom(name);
        bindSocket(socket.id, room.code, player.id);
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
      const result = joinRoom(code, name);
      if ("error" in result) {
        ack(result);
        return;
      }
      const { room, player, token } = result;
      bindSocket(socket.id, room.code, player.id);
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
        const result = resumeSession(token, socket.id);
        if ("reason" in result) {
          ack({ error: "Ta session a expiré.", reason: result.reason });
          return;
        }
        const { room, player, supersededSocketId } = result;
        if (supersededSocketId) {
          const supersededSocket = io.sockets.sockets.get(supersededSocketId);
          if (supersededSocket) {
            supersededSocket.emit(SOCKET_EVENTS.SESSION_SUPERSEDED);
            supersededSocket.disconnect(true);
          }
        }
        void socket.join(room.code);
        void socket.join(player.id);
        ack({ room, playerId: player.id, role: getAssignment(room.code, player.id) });
        broadcastRoomState(room);
      },
    );

    on(SOCKET_EVENTS.ROOM_LEAVE, (ack?: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      unbindSocket(socket.id);
      if (session) {
        const { room, playerId } = session;
        void socket.leave(room.code);
        void socket.leave(playerId);
        const updated = removePlayer(playerId);
        if (updated) {
          broadcastRoomState(updated);
        }
      }
      ack?.({ ok: true });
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
      markReady(room, playerId);
      if (!room.night && isReadyToStartNight(room)) {
        startNight(room, () => broadcastRoomState(room));
      }
      broadcastRoomState(room);
      ack({ ok: true });
    });

    on(SOCKET_EVENTS.NIGHT_PASS, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = passWord(room, playerId);
      if ("error" in result) {
        ack(result);
        return;
      }
      ack({ ok: true });
      broadcastRoomState(room);
      // A new dream card was drawn (round not over yet) — re-notify every spirit privately
      // with their updated word, same pattern as ROOM_START below.
      if (result.updatedAssignments) {
        for (const [updatedPlayerId, assignment] of result.updatedAssignments) {
          io.to(updatedPlayerId).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignment);
        }
      }
    });

    on(SOCKET_EVENTS.NIGHT_MARK_FOUND, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = markWordFound(room, playerId);
      if ("error" in result) {
        ack(result);
        return;
      }
      ack({ ok: true });
      broadcastRoomState(room);
      if (result.updatedAssignments) {
        for (const [updatedPlayerId, assignment] of result.updatedAssignments) {
          io.to(updatedPlayerId).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignment);
        }
      }
    });

    on(SOCKET_EVENTS.NIGHT_MARK_WRONG, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const result = markWordWrong(room, playerId);
      if ("error" in result) {
        ack(result);
        return;
      }
      ack({ ok: true });
      broadcastRoomState(room);
      if (result.updatedAssignments) {
        for (const [updatedPlayerId, assignment] of result.updatedAssignments) {
          io.to(updatedPlayerId).emit(SOCKET_EVENTS.ROLE_ASSIGNED, assignment);
        }
      }
    });

    on(
      SOCKET_EVENTS.DAY_RECOUNT_SUBMIT,
      (payload: DayRecountPayload, ack: (res: ActionAck) => void) => {
        const session = findSession(socket.id);
        if (!session) {
          ack({ error: "Vous ne faites partie d'aucune partie." });
          return;
        }
        const { room, playerId } = session;
        const citedCount = typeof payload?.citedCount === "number" ? payload.citedCount : -1;
        const result = submitRecount(room, playerId, citedCount);
        if ("error" in result) {
          ack(result);
          return;
        }
        ack({ ok: true });
        broadcastRoomState(room);
      },
    );

    on(SOCKET_EVENTS.ROOM_NEXT_ROUND, (ack: (res: ActionAck) => void) => {
      const session = findSession(socket.id);
      if (!session) {
        ack({ error: "Vous ne faites partie d'aucune partie." });
        return;
      }
      const { room, playerId } = session;
      const player = room.players.find((p) => p.id === playerId);
      if (!player?.isHost) {
        ack({ error: "Seul l'hôte peut passer à la manche suivante." });
        return;
      }
      const assignments = advanceRound(room);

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
        const updated = forceDropPlayer(room, target.id);
        ack({ ok: true });
        if (updated) {
          broadcastRoomState(updated);
        }
      },
    );

    on("disconnect", () => {
      console.log(`[socket] client disconnected: ${socket.id}`);
      const result = markDisconnected(socket.id);
      if (!result) return;
      const { room, playerId } = result;
      skipActiveSpirit(room, playerId);
      broadcastRoomState(room);
    });
  });

  // Periodic sweep: expires grace periods, promotes hosts, unsticks stalled rounds, and
  // deletes long-empty rooms (docs/steps/08-polish.md #2). `.unref()` so this timer never
  // keeps the process (or the test runner) alive on its own.
  setInterval(() => {
    try {
      const changes = sweepRooms(Date.now());
      for (const { room, deleted } of changes) {
        if (!deleted) {
          broadcastRoomState(room);
        }
      }
    } catch (error) {
      console.error("[sweep]", error);
    }
  }, 5_000).unref();
}

import { useCallback, useEffect, useState } from "react";
import {
  SOCKET_EVENTS,
  type ActionAck,
  type DayCheckPayload,
  type ForceDropPayload,
  type NightActionPayload,
  type RoleAssignedPayload,
  type RoleAssignment,
  type Room,
  type RoomAck,
  type RoomCreatePayload,
  type RoomJoinPayload,
  type SessionResumeAck,
  type SessionResumePayload,
  type SetNightPayload,
} from "@when-i-dream/shared";
import { clearSession, getSocket, loadSession, saveSession } from "./useSocketConnection";

/**
 * Manages the client's current room state and exposes create/join/leave/
 * start actions. Listens for `room:state` broadcasts to stay in sync with
 * every other member of the room in real time.
 *
 * Also owns session resume (docs/steps/08-polish.md #2): on every socket "connect" — the
 * first one on load, and any reconnect after a network drop — a stashed session token (if
 * any) is replayed via SESSION_RESUME so the player comes back into their room and role
 * without a re-join. `resuming` is true while that round-trip is in flight, so callers can
 * show a loading state instead of flashing the home/join screen.
 */
export function useRoom() {
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<RoleAssignment | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [resuming, setResuming] = useState<boolean>(() => loadSession() !== null);

  useEffect(() => {
    const socket = getSocket();

    function handleRoomState(nextRoom: Room): void {
      setRoom((current) =>
        current && current.code === nextRoom.code ? nextRoom : (current ?? nextRoom),
      );
    }

    function handleRoleAssigned(assignment: RoleAssignedPayload): void {
      setRole(assignment);
    }

    function handleSessionSuperseded(): void {
      clearSession();
      setRoom(null);
      setRole(null);
      setPlayerId(null);
      setResuming(false);
      setError("Partie ouverte dans un autre onglet.");
    }

    function handleConnect(): void {
      const stored = loadSession();
      if (!stored) return;
      setResuming(true);
      const payload: SessionResumePayload = { token: stored.token };
      socket.emit(SOCKET_EVENTS.SESSION_RESUME, payload, (ack: SessionResumeAck) => {
        if ("error" in ack) {
          clearSession();
          setRoom(null);
          setRole(null);
          setPlayerId(null);
          setResuming(false);
          setError("Ta session a expiré.");
          return;
        }
        setRoom(ack.room);
        setRole(ack.role);
        setPlayerId(ack.playerId);
        setResuming(false);
      });
    }

    // Registered before the socket connects (or immediately replayed below if it's already
    // connected by the time this effect runs) so the first "connect" is never missed.
    socket.on(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
    socket.on(SOCKET_EVENTS.ROLE_ASSIGNED, handleRoleAssigned);
    socket.on(SOCKET_EVENTS.SESSION_SUPERSEDED, handleSessionSuperseded);
    socket.on("connect", handleConnect);

    // Messages held while the screen was locked would be counted from their late reception:
    // ask for a fresh state, with fresh remaining times.
    function handleVisible(): void {
      if (document.visibilityState === "visible" && socket.connected) handleConnect();
    }
    document.addEventListener("visibilitychange", handleVisible);

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.off(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
      socket.off(SOCKET_EVENTS.ROLE_ASSIGNED, handleRoleAssigned);
      socket.off(SOCKET_EVENTS.SESSION_SUPERSEDED, handleSessionSuperseded);
      socket.off("connect", handleConnect);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, []);

  const createRoom = useCallback((name: string) => {
    setError(null);
    const socket = getSocket();
    const payload: RoomCreatePayload = { name };
    socket.emit(SOCKET_EVENTS.ROOM_CREATE, payload, (ack: RoomAck) => {
      if ("error" in ack) {
        setError(ack.error);
        return;
      }
      setRoom(ack.room);
      setPlayerId(ack.playerId);
      saveSession({ token: ack.sessionToken, code: ack.room.code, name });
    });
  }, []);

  const joinRoom = useCallback((code: string, name: string) => {
    setError(null);
    const socket = getSocket();
    const payload: RoomJoinPayload = { code: code.toUpperCase(), name };
    socket.emit(SOCKET_EVENTS.ROOM_JOIN, payload, (ack: RoomAck) => {
      if ("error" in ack) {
        setError(ack.error);
        return;
      }
      setRoom(ack.room);
      setPlayerId(ack.playerId);
      saveSession({ token: ack.sessionToken, code: ack.room.code, name });
    });
  }, []);

  const leaveRoom = useCallback(() => {
    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.ROOM_LEAVE, () => {
      setRoom(null);
      setRole(null);
      setPlayerId(null);
      clearSession();
    });
  }, []);

  const startGame = useCallback(() => {
    setError(null);
    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.ROOM_START, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const setNightSeconds = useCallback((seconds: number) => {
    setError(null);
    const payload: SetNightPayload = { seconds };
    getSocket().emit(SOCKET_EVENTS.ROOM_SET_NIGHT, payload, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const setReady = useCallback(() => {
    setError(null);
    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.PLAYER_READY, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const nightAction = useCallback((event: string, wordNumber: number) => {
    setError(null);
    const payload: NightActionPayload = { wordNumber };
    getSocket().emit(event, payload, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const passWord = useCallback(
    (wordNumber: number) => nightAction(SOCKET_EVENTS.NIGHT_PASS, wordNumber),
    [nightAction],
  );
  const markWordFound = useCallback(
    (wordNumber: number) => nightAction(SOCKET_EVENTS.NIGHT_MARK_FOUND, wordNumber),
    [nightAction],
  );
  const markWordWrong = useCallback(
    (wordNumber: number) => nightAction(SOCKET_EVENTS.NIGHT_MARK_WRONG, wordNumber),
    [nightAction],
  );

  const checkWord = useCallback((index: number, checked: boolean) => {
    setError(null);
    const payload: DayCheckPayload = { index, checked };
    getSocket().emit(SOCKET_EVENTS.DAY_CHECK, payload, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const submitRecount = useCallback(() => {
    setError(null);
    getSocket().emit(SOCKET_EVENTS.DAY_RECOUNT_SUBMIT, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const nextRound = useCallback(() => {
    setError(null);
    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.ROOM_NEXT_ROUND, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const rematch = useCallback(() => {
    setError(null);
    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.ROOM_REMATCH, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  const forceDrop = useCallback((targetPlayerId: string) => {
    setError(null);
    const socket = getSocket();
    const payload: ForceDropPayload = { playerId: targetPlayerId };
    socket.emit(SOCKET_EVENTS.ROOM_FORCE_DROP, payload, (ack: ActionAck) => {
      if ("error" in ack) {
        setError(ack.error);
      }
    });
  }, []);

  return {
    room,
    error,
    role,
    playerId,
    resuming,
    createRoom,
    joinRoom,
    leaveRoom,
    startGame,
    setNightSeconds,
    setReady,
    passWord,
    markWordFound,
    markWordWrong,
    checkWord,
    submitRecount,
    nextRound,
    rematch,
    forceDrop,
  };
}

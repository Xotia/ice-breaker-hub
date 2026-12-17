import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_EVENTS } from "@when-i-dream/shared";

/** Même origine que la page : le hub porte les sockets du jeu sous /when-i-dream/socket.io. */
const SOCKET_PATH = "/when-i-dream/socket.io";

let socket: Socket | undefined;

/**
 * Returns the singleton Socket.io client connection, creating it on first
 * use. Shared by every hook/component that needs to emit or listen for
 * events — never instantiate a second `io(...)` connection.
 */
export function getSocket(): Socket {
  socket ??= io({ path: SOCKET_PATH, autoConnect: true });
  return socket;
}

const SESSION_STORAGE_KEY = "wid.session";

/** Client-side stash of the secret session token used to resume a room after a reload or a
 *  fresh socket (see docs/steps/08-polish.md #2). Never sent anywhere except SESSION_RESUME. */
export interface StoredSession {
  token: string;
  code: string;
  name: string;
}

/** Reads the stashed session, if any. Never throws — private browsing / quota errors and
 *  malformed JSON are all treated as "no session". */
export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // localStorage unavailable (private browsing, quota) — session just won't persist.
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Connects to the realtime server and exposes connection state.
 *
 * Also listens for `visibilitychange`: iOS Safari can leave a suspended socket closed
 * without auto-retrying once the tab/app comes back to the foreground, so on becoming
 * visible again we explicitly re-`connect()` if the socket isn't already connected.
 */
export function useSocketConnection(): boolean {
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const currentSocket = getSocket();

    function handleConnect(): void {
      setIsConnected(true);
      currentSocket.emit(SOCKET_EVENTS.PING);
    }

    function handleDisconnect(): void {
      setIsConnected(false);
    }

    function handleVisibilityChange(): void {
      if (document.visibilityState === "visible" && !currentSocket.connected) {
        currentSocket.connect();
      }
    }

    currentSocket.on("connect", handleConnect);
    currentSocket.on("disconnect", handleDisconnect);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    setIsConnected(currentSocket.connected);

    return () => {
      currentSocket.off("connect", handleConnect);
      currentSocket.off("disconnect", handleDisconnect);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return isConnected;
}

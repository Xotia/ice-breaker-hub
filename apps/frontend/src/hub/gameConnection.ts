// Connexion temps réel commune aux jeux en réseau.
//
// Après chaque (re)connexion, le joueur rejoint sa partie tout seul et le
// serveur lui renvoie l'état de la manche. `ready` ne passe à vrai qu'une fois
// cet état reçu : une action envoyée avant serait refusée par le serveur.

import { io, type Socket } from "socket.io-client";

const JOIN_EVENT = "join-session";
const JOINED_EVENT = "game-state-sync";
/** Refus définitif du serveur : se reconnecter n'y changerait rien. */
const REFUSED_EVENT = "session-refused";
const JOIN_TIMEOUT_MS = 4000;

export interface GameConnection {
  socket: Socket;
  /** Rejoint la partie, ou ne fait rien si ce joueur y est déjà. */
  enter: (playerId: string, sessionId: string) => void;
  leave: () => void;
  isReady: () => boolean;
  /** Pourquoi le serveur a refusé la jointure, ou `null`. */
  refusal: () => string | null;
  subscribe: (listener: () => void) => () => void;
}

export function createGameConnection(namespace: string): GameConnection {
  const socket = io(namespace, {
    autoConnect: false,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 3000,
    // Long-polling seulement : en WebSocket, des coupures brutales ont été
    // constatées dans le navigateur. Suffisant pour ces jeux.
    transports: ["polling"],
  });

  let identity: { playerId: string; sessionId: string } | null = null;
  let ready = false;
  let refused: { playerId: string; sessionId: string; message: string } | null = null;
  let joinTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function setReady(next: boolean) {
    if (ready === next) return;
    ready = next;
    notify();
  }

  function setRefused(next: typeof refused) {
    if (refused === next) return;
    refused = next;
    notify();
  }

  function reconnect() {
    socket.disconnect();
    socket.connect();
  }

  function join() {
    if (!identity) return;
    clearTimeout(joinTimer);
    joinTimer = setTimeout(reconnect, JOIN_TIMEOUT_MS);
    socket.emit(JOIN_EVENT, identity);
  }

  socket.on("connect", join);
  socket.on("disconnect", () => {
    clearTimeout(joinTimer);
    setReady(false);
  });
  socket.on(JOINED_EVENT, () => {
    clearTimeout(joinTimer);
    setReady(true);
  });
  socket.on(REFUSED_EVENT, ({ message }: { message: string }) => {
    if (!identity) return;
    clearTimeout(joinTimer);
    setRefused({ ...identity, message });
    identity = null;
    socket.disconnect();
  });

  // Un téléphone déverrouillé peut croire à tort sa connexion encore vivante :
  // rejoindre à nouveau la vérifie et rattrape ce qui a été manqué.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !identity) return;
    if (socket.connected) join();
    else socket.connect();
  });

  return {
    socket,
    enter(playerId, sessionId) {
      const isSame =
        identity?.playerId === playerId && identity.sessionId === sessionId;
      if (isSame && socket.active) return;
      if (refused?.playerId === playerId && refused.sessionId === sessionId) return;
      setRefused(null);
      identity = { playerId, sessionId };
      reconnect();
    },
    leave() {
      identity = null;
      setRefused(null);
      socket.disconnect();
    },
    isReady: () => ready,
    refusal: () => refused?.message ?? null,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

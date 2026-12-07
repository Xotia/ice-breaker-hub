// Connexion Socket.IO du jeu Undercover (namespace `/undercover`).
//
// `autoConnect: false` (connexion établie explicitement dans le Lobby/la
// partie via `socket.connect()`). `reconnection: true` : un socket inactif
// trop longtemps (ping-timeout) se déconnecte silencieusement côté serveur ;
// sans reconnexion auto, la partie reste bloquée (plus personne ne peut agir)
// jusqu'à un rechargement manuel de la page — particulièrement probable en
// mode hors-ligne, où les joueurs passent le plus clair de leur temps à
// parler à voix haute plutôt qu'à toucher l'écran. Sur `reconnect`, on
// ré-émet JOIN_SESSION pour rejoindre la room et rafraîchir le `socketId`
// serveur (le hook `useSocketEvents`/les pages n'ont besoin de rien faire de
// plus : c'est le même mécanisme que la resynchronisation au rechargement).
//
// Le WebSocket se connecte directement au backend (port 3000) sans passer par
// le proxy Vite — seul le REST (`/sessions`) est proxifié.

import { io } from 'socket.io-client';
import { UndercoverEvents } from '@undercover/shared';

const URL = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:3000`;

export const socket = io(`${URL}/undercover`, {
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});

socket.on('reconnect', () => {
  const playerId = localStorage.getItem('playerId');
  const sessionId = localStorage.getItem('sessionId');
  if (playerId && sessionId) {
    socket.emit(UndercoverEvents.JOIN_SESSION, { playerId, sessionId });
  }
});

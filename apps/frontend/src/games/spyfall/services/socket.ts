// Connexion Socket.IO du jeu Spyfall (namespace `/spyfall`).
//
// `autoConnect: false` : la connexion est établie explicitement dans le Lobby
// (`socket.connect()`), pas au chargement du module.
// `reconnection: true` : un socket inactif trop longtemps (ping-timeout) se
// déconnecte silencieusement côté serveur ; sans reconnexion auto, la partie
// reste bloquée (plus personne ne peut agir) jusqu'à un rechargement manuel
// (constaté en production sur Undercover, qui partage ce même pattern — voir
// son `services/socket.ts`). Sur `reconnect`, on ré-émet JOIN_SESSION pour
// rejoindre la room et rafraîchir le `socketId` serveur.
//
// Le WebSocket se connecte directement au backend (port 3000) sans passer par le
// proxy Vite — c'est normal, seul le REST (`/sessions`, `/api`) est proxifié.

import { io } from 'socket.io-client';
import { SpyfallEvents } from '@spyfall/shared';

const URL = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:3000`;

export const socket = io(`${URL}/spyfall`, {
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  // `transports: ['polling']` : constaté en test réel (navigateur, pas Node)
  // sur Undercover — une fois upgradée en WebSocket, la connexion se fait
  // fermer brutalement par le navigateur ("transport close" / "websocket
  // connection closed") de façon reproductible. En restant sur le
  // long-polling (fiable dans tous les tests), on évite la classe de bug
  // entière — léger surcoût réseau, sans impact perceptible pour un jeu tour
  // par tour. Voir `undercover/services/socket.ts` pour le détail.
  transports: ['polling'],
});

socket.on('reconnect', () => {
  const playerId = localStorage.getItem('playerId');
  const sessionId = localStorage.getItem('sessionId');
  if (playerId && sessionId) {
    socket.emit(SpyfallEvents.JOIN_SESSION, { playerId, sessionId });
  }
});

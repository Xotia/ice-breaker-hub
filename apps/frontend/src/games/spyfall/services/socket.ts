// Connexion Socket.IO du jeu Spyfall (namespace `/spyfall`).
//
// `autoConnect: false` : la connexion est établie explicitement dans le Lobby
// (`socket.connect()`), pas au chargement du module.
// `reconnection: false` : la reconnexion automatique sera gérée plus tard (Phase 2
// du plan produit) ; on garde un comportement déterministe pour le MVP.
//
// Le WebSocket se connecte directement au backend (port 3000) sans passer par le
// proxy Vite — c'est normal, seul le REST (`/sessions`, `/api`) est proxifié.

import { io } from 'socket.io-client';

const URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const socket = io(`${URL}/spyfall`, {
  autoConnect: false,
  reconnection: false,
});

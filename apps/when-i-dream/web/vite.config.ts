import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// When I Dream est servi par le backend du hub sous /when-i-dream/, sur le même
// port que l'API et les sockets. Pas de service worker : un téléphone invité ne
// doit jamais rester bloqué sur une ancienne version en cache.
export default defineConfig({
  base: "/when-i-dream/",
  plugins: [react()],
  server: {
    port: 5174,
    // En développement, le backend du hub (port 3000) porte les sockets du jeu.
    proxy: {
      "/when-i-dream/socket.io": { target: "http://localhost:3000", ws: true },
      "/journal": "http://localhost:3000",
    },
  },
});

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // `@spyfall/shared` et `@undercover/shared` sont des packages workspace liés
  // compilés en CommonJS. Vite ne pré-bundle pas les packages liés par défaut
  // et échoue alors à résoudre leurs exports nommés (`SpyfallEvents`,
  // `UndercoverEvents`, etc.) en ESM natif. On force leur pré-bundling pour
  // bénéficier de l'interop CJS→ESM d'esbuild.
  //
  // ATTENTION (piège vécu) : le cache de pré-bundling de Vite (`node_modules/
  // .vite/deps`) n'est invalidé que sur changement de `package.json`/lockfile
  // — PAS quand seul le `dist/` d'un package lié change (ex : ajout d'un
  // événement dans `shared-undercover`). Après avoir rebuild un package
  // partagé, un simple `npm run dev` peut donc servir une version obsolète
  // (au niveau serveur ET dans le cache HTTP du navigateur, qui traite ces
  // URLs `?v=hash` comme immuables). Si un changement dans `shared-*` ne
  // semble "pas pris en compte" côté client : supprimer `node_modules/.vite`,
  // relancer le serveur ET vider le cache navigateur (rechargement forcé) sur
  // chaque appareil connecté — pas seulement redémarrer le serveur.
  optimizeDeps: {
    include: ['@spyfall/shared', '@undercover/shared', '@rank-king/shared', '@blind-test/shared'],
  },
  server: {
    host: true,
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
    // Le front n'appelle que des chemins relatifs : en production le backend
    // sert tout sur un seul port, en développement ce proxy fait le relais.
    proxy: {
      '/sessions': 'http://localhost:3000',
      '/api': 'http://localhost:3000',
      '/journal': 'http://localhost:3000',
      '/socket.io': { target: 'http://localhost:3000', ws: true },
      // When I Dream est une appli à part, servie par le backend.
      '/when-i-dream': { target: 'http://localhost:3000', ws: true },
    },
  },
})

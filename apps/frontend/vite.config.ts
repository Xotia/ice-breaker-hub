import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // `@spyfall/shared` est un package workspace lié compilé en CommonJS. Vite ne
  // pré-bundle pas les packages liés par défaut et échoue alors à résoudre ses
  // exports nommés (`SpyfallEvents`, `SpyfallPhase`) en ESM natif. On force son
  // pré-bundling pour bénéficier de l'interop CJS→ESM d'esbuild.
  optimizeDeps: {
    include: ['@spyfall/shared'],
  },
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
    // Spyfall (services/api.ts) appelle des chemins relatifs (`/sessions`, `/api/...`)
    // en s'appuyant sur ce proxy dev vers le backend NestJS (port 3000).
    proxy: {
      '/sessions': 'http://localhost:3000',
      '/api': 'http://localhost:3000',
    },
  },
})

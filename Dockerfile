FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY shared/package.json shared/
COPY shared-spyfall/package.json shared-spyfall/
COPY shared-undercover/package.json shared-undercover/
COPY shared-rank-king/package.json shared-rank-king/
COPY shared-blind-test/package.json shared-blind-test/
COPY apps/when-i-dream/shared/package.json apps/when-i-dream/shared/
COPY apps/when-i-dream/server/package.json apps/when-i-dream/server/
COPY apps/when-i-dream/web/package.json apps/when-i-dream/web/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/hub.sqlite JOURNAL_DIR=/journal
WORKDIR /app
COPY --from=build /app ./
# Pas de volume pour la base : les parties sont jetables, chaque déploiement
# repart à neuf. Seul le journal est gardé (volume nommé de compose.yml) : un
# volume neuf reprend le propriétaire du dossier de l'image, ici `node`.
RUN mkdir /data /journal && chown node:node /data /journal
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/backend/dist/main.js"]

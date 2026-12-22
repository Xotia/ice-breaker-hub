# Fauxculte React

Hub de jeux icebreaker multijoueurs en temps réel, pensé pour des groupes qui
jouent ensemble sur leurs téléphones ou ordinateurs portables : un hôte crée
une session, les autres joueurs la rejoignent avec un code.

## Jeux disponibles

- **Faux-Culte** — quiz buzzer sur les répliques et films cultes.
- **Spyfall** — jeu de déduction sociale : retrouvez l'espion parmi vous.
- **Undercover** — jeu de déduction sociale par les mots. Règles complètes :
  [docs/UNDERCOVER_RULES.md](docs/UNDERCOVER_RULES.md).
- **Rank King** — le Roi classe les joueurs selon un thème secret, les autres
  devinent le thème. Règles : [docs/RANK_KING_RULES.md](docs/RANK_KING_RULES.md).
- **Blind Test** — un animateur lance des extraits depuis son propre lecteur
  de musique, les joueurs buzzent. Règles : [docs/BLIND_TEST_RULES.md](docs/BLIND_TEST_RULES.md).
- **Une famille en or** — deux équipes, un animateur qui révèle les réponses,
  trois fautes et vol des points. Règles :
  [apps/frontend/src/games/famille-en-or/README.md](apps/frontend/src/games/famille-en-or/README.md).
- **When I Dream** — le rêveur, les yeux fermés, devine les mots que les
  esprits lui soufflent. Règles : [apps/when-i-dream/RULES.md](apps/when-i-dream/RULES.md).

## Stack technique

Monorepo npm workspaces :

- **`apps/backend`** — NestJS, Socket.IO (WebSockets), TypeORM + better-sqlite3
- **`apps/frontend`** — React 19, Vite, React Router, Zustand, socket.io-client
- **`shared`**, **`shared-spyfall`**, **`shared-undercover`**,
  **`shared-rank-king`**, **`shared-blind-test`** — packages de
  types et évènements Socket.IO partagés entre frontend et backend, un par jeu
  (ex. `@undercover/shared`)

## When I Dream

Le jeu vit dans `apps/when-i-dream/` (`server/`, `web/`, `shared/`), avec ses
propres packages `@when-i-dream/*`. Il tourne **dans le processus du backend**,
sur le même port : le serveur de jeu s'attache au serveur HTTP du hub
(`attachWhenIDream`, chargé par `import()` dynamique dans
`apps/backend/src/common/when-i-dream.ts`), ses sockets sont sur
`/when-i-dream/socket.io` et son front compilé est servi sous `/when-i-dream/`
(sans service worker). La carte du hub fait un chargement de page complet.

- Build : `npm run build` compile `shared`, `server` puis `web` du jeu avant le
  backend (`build:when-i-dream`).
- Développement : `npm run dev` (hub + backend sur 3000), puis
  `npm run dev:when-i-dream` pour le front du jeu sur
  `http://localhost:5174/when-i-dream/` (proxy des sockets vers le backend).
  Après une modification de `server/` ou `shared/`, relancer leur build
  (`npm run build:when-i-dream`, `npm run build --workspace=@when-i-dream/shared`)
  puis le backend.
- `WHEN_I_DREAM_NIGHT_MS` : durée de la nuit en ms (120000 par défaut, 8000 dans
  les tests e2e).
- Les cartes sont dans `apps/when-i-dream/server/data/*.json`.

## Prérequis

- Node.js
- npm

## Installation

```bash
npm install
```

## Démarrage en développement

Lance en parallèle le backend et le frontend :

```bash
npm run dev
```

Ou individuellement :

```bash
npm run dev:backend
npm run dev:frontend
```

> Si tu modifies les types partagés d'un jeu (`shared-spyfall` ou
> `shared-undercover`), lance leur build en mode watch dans un terminal à
> part : `npm run dev --workspace=shared-spyfall` (ou `shared-undercover`).
> Le package `shared` (Faux-Culte) est consommé directement depuis ses
> sources TypeScript et n'a pas besoin d'être buildé.

## Tests

```bash
npm test
```

Compile, puis lance les tests du serveur et les parties simulées (Playwright).
La première fois : `npx playwright install chromium`.

## Déploiement

Sur le NAS, dans `/volume1/projects/ice-breaker-hub` :

```bash
git pull && sudo docker compose up -d --build
```

L'appli répond sur `http://<adresse du NAS>:3080`, santé sur `/health`. Elle
reste sur le Wi-Fi de la maison : ne pas l'exposer sur Internet.

| Variable | Défaut | Rôle |
|---|---|---|
| `HUB_PORT` | 3080 | Port sur le NAS (`compose.yml`) |
| `PORT` | 3000 | Port du serveur |
| `DATABASE_PATH` | `data.sqlite` | Fichier SQLite |
| `CORS_ORIGINS` | réseau local | Origines autorisées, séparées par des virgules |

Secours sur un PC, sans Docker : `npm run build`, puis `npm start`, et
`http://<adresse du PC>:3000`.

## Structure du projet

```
apps/
  backend/            # API NestJS + WebSockets (un module par jeu)
  frontend/            # Application React (un dossier par jeu sous src/games/)
  when-i-dream/        # When I Dream : server/, web/, shared/ (servi sous /when-i-dream/)
shared/                # Types partagés Faux-Culte (@fauxculte/shared)
shared-spyfall/        # Types partagés Spyfall (@spyfall/shared)
shared-undercover/     # Types partagés Undercover (@undercover/shared)
shared-rank-king/      # Types partagés Rank King (@rank-king/shared)
shared-blind-test/     # Types partagés Blind Test (@blind-test/shared)
docs/                  # Documentation du projet
```

## Documentation

- [docs/NOUVEAU_JEU.md](docs/NOUVEAU_JEU.md) — comment ajouter un nouveau jeu
  au hub
- [docs/UNDERCOVER_RULES.md](docs/UNDERCOVER_RULES.md) — règles du jeu
  Undercover
- [docs/RANK_KING_RULES.md](docs/RANK_KING_RULES.md) — règles du jeu Rank King
- [docs/BLIND_TEST_RULES.md](docs/BLIND_TEST_RULES.md) — règles du jeu Blind Test

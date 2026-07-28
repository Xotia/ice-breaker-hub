# Contexte — Créer un nouveau jeu ice-breaker

Ce document est le point de départ pour développer un nouveau jeu ice-breaker en standalone,
en respectant les conventions de la plateforme afin que l'intégration future soit mécanique.

---

## Vision plateforme

La plateforme ice-breaker est un hub commun qui regroupe plusieurs jeux multijoueur temps réel.
Chaque jeu est un **module indépendant** (frontend + backend) qui partage :
- le même mécanisme d'identité (pseudo + avatar + sessionId stockés en localStorage)
- le même pattern de session (code court 8 caractères, premier joueur = hôte)
- la même stack technique (React/NestJS/Socket.IO)

Le projet de référence est **Faux-Culte**, situé dans `fauxculte-react/`.
Un nouveau jeu doit être développé en standalone dans son propre répertoire,
puis intégré dans la plateforme comme module une fois prêt.

---

## Stack technique à respecter

| Couche | Technologie | Version |
|--------|-------------|---------|
| Frontend framework | React | 19.x |
| Routing | React Router DOM | v7 |
| State management | Zustand | 5.x |
| WebSocket client | Socket.IO Client | 4.8.x |
| Build tool | Vite | 8.x |
| Langage frontend | TypeScript | 5.x |
| Backend framework | NestJS | 11.x |
| ORM | TypeORM | 0.3.x |
| Base de données | better-sqlite3 | 12.x |
| WebSocket serveur | Socket.IO via NestJS | 4.8.x |
| Langage backend | TypeScript | 5.x |
| Monorepo | npm workspaces | — |

---

## Structure de dossiers à créer

```
mon-jeu/                          ← répertoire racine du nouveau jeu
├── package.json                  ← workspaces: ["apps/*", "shared"]
├── apps/
│   ├── frontend/
│   │   ├── src/
│   │   │   ├── games/
│   │   │   │   └── mon-jeu/      ← tout le code du jeu ici
│   │   │   │       ├── pages/
│   │   │   │       ├── components/
│   │   │   │       ├── hooks/
│   │   │   │       ├── store/        ← gameStore.ts (Zustand)
│   │   │   │       └── services/     ← socket.ts
│   │   │   ├── hub/
│   │   │   │   └── AuthContext.tsx   ← identité partagée (voir section dédiée)
│   │   │   ├── App.tsx
│   │   │   ├── main.tsx
│   │   │   └── index.css
│   │   ├── vite.config.ts
│   │   ├── tsconfig.json
│   │   └── package.json
│   └── backend/
│       ├── src/
│       │   ├── auth/
│       │   │   ├── entities/
│       │   │   │   ├── session.entity.ts   ← identique à Faux-Culte (voir ci-dessous)
│       │   │   │   └── player.entity.ts    ← identique à Faux-Culte (voir ci-dessous)
│       │   │   ├── session/                ← SessionService + SessionController
│       │   │   ├── player/                 ← PlayerService + PlayerController
│       │   │   └── auth.module.ts
│       │   ├── games/
│       │   │   └── mon-jeu/
│       │   │       ├── entities/           ← entités spécifiques au jeu
│       │   │       ├── [feature]/          ← modules NestJS du jeu
│       │   │       └── mon-jeu.module.ts
│       │   ├── app.module.ts
│       │   └── main.ts
│       ├── tsconfig.json
│       └── package.json
└── shared/
    ├── src/
    │   ├── types.ts    ← IPlayer, ISession (communs) + types spécifiques au jeu
    │   └── events.ts   ← enum des événements WebSocket du jeu
    └── package.json
```

---

## Mécanisme d'identité — à reproduire à l'identique

Le joueur n'a pas de compte. Son identité est :
- `playerId` : UUID généré par le backend à la création du joueur
- `sessionId` : code de 8 caractères généré par le backend (ex : `A3BF92C1`)
- `pseudo` : saisi par le joueur
- `avatar` : emoji ou identifiant choisi par le joueur

Ces 4 valeurs sont persistées en `localStorage` et rechargées au démarrage.

### AuthContext frontend à créer

```tsx
// apps/frontend/src/hub/AuthContext.tsx

interface AuthState {
  playerId: string | null;
  sessionId: string | null;
  pseudo: string;
  avatar: string;
  setIdentity: (playerId: string, sessionId: string, pseudo: string, avatar: string) => void;
  clearIdentity: () => void;
}

// Initialisation depuis localStorage
const initial = {
  playerId: localStorage.getItem('playerId'),
  sessionId: localStorage.getItem('sessionId'),
  pseudo: localStorage.getItem('pseudo') ?? '',
  avatar: localStorage.getItem('avatar') ?? '',
};

// setIdentity doit aussi écrire dans localStorage
// clearIdentity doit nettoyer localStorage
```

### Entité Session backend (identique entre tous les jeux)

```typescript
// apps/backend/src/auth/entities/session.entity.ts
@Entity()
export class Session {
  @PrimaryColumn()
  id: string; // 8 chars uppercase ex: "A3BF92C1"

  @CreateDateColumn()
  createdAt: Date;

  @Column({ nullable: true })
  hostPlayerId: string; // premier joueur à rejoindre

  // Ajouter ici les colonnes de config spécifiques au jeu si nécessaire
  // ex: @Column({ default: 5 }) nbRounds: number;

  @OneToMany(() => Player, (player) => player.session)
  players: Player[];
}
```

### Entité Player backend (identique entre tous les jeux)

```typescript
// apps/backend/src/auth/entities/player.entity.ts
@Entity()
export class Player {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  pseudo: string;

  @Column()
  avatar: string;

  @Column()
  sessionId: string;

  @Column({ type: 'text', nullable: true })
  socketId: string | null; // mis à jour à chaque connexion WebSocket

  @ManyToOne(() => Session, (session) => session.players)
  @JoinColumn({ name: 'sessionId' })
  session: Session;
}
```

### SessionService — endpoints REST à exposer

```
POST /sessions               → crée une session, retourne { id: "A3BF92C1" }
GET  /sessions/:id           → retourne la session avec ses players
POST /sessions/:id/players   → crée un joueur, retourne { playerId, sessionId }
                               le premier joueur devient automatiquement hostPlayerId
```

---

## WebSocket — conventions

### Namespace

Chaque jeu utilise son propre namespace Socket.IO pour éviter les collisions :

```typescript
// Backend — gateway NestJS
@WebSocketGateway({ namespace: 'mon-jeu', cors: { origin: /^http:\/\/localhost:\d+$/ } })
export class MonJeuGateway implements OnGatewayDisconnect { ... }
```

```typescript
// Frontend — connexion Socket.IO
const socket = io('http://localhost:3000/mon-jeu', {
  autoConnect: false,
  reconnection: false,
});
```

### Événements obligatoires (communs à tous les jeux)

Ces événements doivent exister dans tout nouveau jeu :

| Direction | Événement | Payload | Description |
|-----------|-----------|---------|-------------|
| Client → Serveur | `join-session` | `{ playerId, sessionId }` | Rejoint la room WebSocket |
| Serveur → Client | `game-state-sync` | `{ session, players, isHost }` | Sync état initial |
| Serveur → Client | `player-joined` | `{ player, players }` | Nouveau joueur |
| Serveur → Client | `player-left` | `{ playerId }` | Joueur déconnecté |
| Serveur → Client | `error` | `{ message }` | Erreur |

### Pattern join-session côté gateway

```typescript
@SubscribeMessage('join-session')
async handleJoin(
  @ConnectedSocket() client: Socket,
  @MessageBody() data: { playerId: string; sessionId: string },
): Promise<void> {
  const session = await this.sessionService.findOne(data.sessionId);
  if (!session) {
    client.emit('error', { message: 'Session not found' });
    return;
  }

  await client.join(data.sessionId);                          // rejoindre la room
  await this.playerService.updateSocketId(data.playerId, client.id); // lier socket au joueur

  if (!session.hostPlayerId) {
    await this.sessionService.setHost(data.sessionId, data.playerId);
  }

  const players = await this.playerService.findBySessionId(data.sessionId);
  const updatedSession = await this.sessionService.findOne(data.sessionId);
  const isHost = updatedSession?.hostPlayerId === data.playerId;

  client.emit('game-state-sync', { session: updatedSession, players, isHost });
  this.server.to(data.sessionId).emit('player-joined', { player, players });
}
```

### handleDisconnect — obligatoire

```typescript
async handleDisconnect(client: Socket): Promise<void> {
  const player = await this.playerService.clearSocketId(client.id);
  if (player) {
    this.server.to(player.sessionId).emit('player-left', { playerId: player.id });
  }
}
```

---

## State management frontend — Zustand

Séparer en deux stores :
1. `AuthContext` (React Context) — identité joueur, partagé entre jeux
2. `useGameStore` (Zustand) — état spécifique au jeu en cours

### Structure minimale du gameStore

```typescript
// apps/frontend/src/games/mon-jeu/store/gameStore.ts
import { create } from 'zustand';

interface GameStore {
  // Lobby
  session: ISession | null;
  players: IPlayer[];
  isHost: boolean;

  // État du jeu (à adapter selon les règles du jeu)
  game: IGame | null;

  // Actions
  setSession: (session: ISession) => void;
  setPlayers: (players: IPlayer[]) => void;
  setIsHost: (isHost: boolean) => void;
  setGame: (game: IGame) => void;
  reset: () => void;
}
```

### Hook useSocketEvents — pattern à suivre

Centraliser tous les listeners WebSocket dans un hook unique :

```typescript
// apps/frontend/src/games/mon-jeu/hooks/useSocketEvents.ts
export function useSocketEvents() {
  const { playerId, sessionId } = useAuth(); // depuis AuthContext
  const { setSession, setPlayers, setIsHost, setGame } = useGameStore();

  useEffect(() => {
    socket.on('game-state-sync', ({ session, players, isHost }) => {
      setSession(session);
      setPlayers(players);
      setIsHost(isHost);
    });

    socket.on('player-joined', ({ players }) => setPlayers(players));
    socket.on('player-left', ({ playerId }) => { /* retirer de la liste */ });

    // ... événements spécifiques au jeu

    return () => {
      socket.off('game-state-sync');
      socket.off('player-joined');
      socket.off('player-left');
      // ...
    };
  }, []);
}
```

---

## Routes frontend — convention de nommage

Les routes du jeu doivent être préfixées avec le slug du jeu :

```
/                                → HubPage (liste des jeux)
/mon-jeu                         → Page d'accueil du jeu (créer/rejoindre)
/mon-jeu/session/:id/lobby       → Salle d'attente
/mon-jeu/session/:id/game        → Partie en cours
/mon-jeu/session/:id/results     → Résultats
```

---

## Types partagés — shared/src/types.ts

Les types `IPlayer` et `ISession` sont communs :

```typescript
export interface IPlayer {
  id: string;
  pseudo: string;
  avatar: string;
  sessionId: string;
  socketId?: string;
  isHost: boolean;
}

export interface ISession {
  id: string;           // 8 chars ex: "A3BF92C1"
  createdAt: string;
  hostPlayerId: string;
  // + colonnes de config spécifiques au jeu
}
```

Ajouter les types spécifiques au jeu dans le même fichier en les nommant avec le préfixe du jeu si nécessaire pour éviter les collisions avec les futurs jeux.

---

## Démarrage du projet

```bash
# Lancer frontend + backend en parallèle
npm run dev

# Frontend uniquement (port 5173)
npm run dev --workspace=apps/frontend

# Backend uniquement (port 3000)
npm run dev --workspace=apps/backend
```

### package.json racine — scripts recommandés

```json
{
  "scripts": {
    "dev": "concurrently \"npm run dev -w apps/frontend\" \"npm run dev -w apps/backend\"",
    "build": "npm run build -w apps/frontend && npm run build -w apps/backend"
  },
  "workspaces": ["apps/*", "shared"]
}
```

---

## Package.json — dépendances exactes à utiliser

### package.json racine

```json
{
  "name": "mon-jeu",
  "version": "1.0.0",
  "private": true,
  "workspaces": ["apps/frontend", "apps/backend", "shared"],
  "scripts": {
    "dev:frontend": "npm run dev --workspace=apps/frontend",
    "dev:backend": "npm run start:dev --workspace=apps/backend",
    "dev": "concurrently \"npm run dev:backend\" \"npm run dev:frontend\""
  },
  "devDependencies": {
    "concurrently": "^8.2.2"
  }
}
```

### apps/frontend/package.json

```json
{
  "name": "frontend",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^19.2.4",
    "react-dom": "^19.2.4",
    "react-router-dom": "^7.13.2",
    "socket.io-client": "^4.8.3",
    "zustand": "^5.0.12"
  },
  "devDependencies": {
    "@types/node": "^24.12.0",
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^6.0.1",
    "typescript": "~5.9.3",
    "vite": "^8.0.1"
  }
}
```

### apps/backend/package.json — dépendances critiques

```json
{
  "name": "backend",
  "version": "0.0.1",
  "private": true,
  "scripts": {
    "start:dev": "nest start --watch",
    "build": "nest build",
    "start:prod": "node dist/main"
  },
  "dependencies": {
    "@nestjs/common": "^11.0.1",
    "@nestjs/core": "^11.0.1",
    "@nestjs/platform-express": "^11.0.1",
    "@nestjs/platform-socket.io": "^11.1.17",
    "@nestjs/typeorm": "^11.0.0",
    "@nestjs/websockets": "^11.1.17",
    "better-sqlite3": "^12.8.0",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1",
    "socket.io": "^4.8.3",
    "typeorm": "^0.3.28",
    "uuid": "^13.0.0"
  },
  "devDependencies": {
    "@nestjs/cli": "^11.0.0",
    "@nestjs/schematics": "^11.0.0",
    "@types/better-sqlite3": "^7.6.13",
    "@types/node": "^22.10.7",
    "@types/uuid": "^10.0.0",
    "ts-node": "^10.9.2",
    "tsconfig-paths": "^4.2.0",
    "typescript": "^5.7.3"
  }
}
```

### shared/package.json

```json
{
  "name": "@mon-jeu/shared",
  "version": "1.0.0",
  "main": "src/index.ts",
  "types": "src/index.ts"
}
```

---

## Configuration Vite — proxy dev

Le frontend tourne sur le port 5173, le backend sur le port 3000.
En développement, configurer un proxy Vite pour éviter les problèmes CORS sur les appels REST :

```typescript
// apps/frontend/vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/sessions': 'http://localhost:3000',
      '/api': 'http://localhost:3000',
    },
  },
});
```

> Note : le WebSocket Socket.IO se connecte directement à `http://localhost:3000/mon-jeu` sans passer par le proxy Vite — c'est normal.

---

## Backend — code complet des couches auth (à copier tel quel)

Ces fichiers sont identiques pour tous les jeux. Les copier sans modification.

### main.ts

```typescript
// apps/backend/src/main.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: /^http:\/\/localhost:\d+$/ });
  await app.listen(3000);
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

### SessionController

```typescript
// apps/backend/src/auth/session/session.controller.ts
import { Controller, Post, Get, Param, NotFoundException } from '@nestjs/common';
import { SessionService } from './session.service';

@Controller('sessions')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Post()
  create() {
    return this.sessionService.create();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const session = await this.sessionService.findOne(id);
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }
}
```

### SessionService

```typescript
// apps/backend/src/auth/session/session.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from '../entities/session.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  async create(): Promise<Session> {
    const session = this.sessionRepository.create({
      id: uuidv4().substring(0, 8).toUpperCase(), // ex: "A3BF92C1"
    });
    return this.sessionRepository.save(session);
  }

  findOne(id: string): Promise<Session | null> {
    return this.sessionRepository.findOne({
      where: { id },
      relations: ['players'],
    });
  }

  async setHost(sessionId: string, hostPlayerId: string): Promise<void> {
    await this.sessionRepository.update(sessionId, { hostPlayerId });
  }
}
```

### PlayerController

```typescript
// apps/backend/src/auth/player/player.controller.ts
import { Controller, Post, Body, Param } from '@nestjs/common';
import { PlayerService } from './player.service';

@Controller('sessions/:sessionId/players')
export class PlayerController {
  constructor(private readonly playerService: PlayerService) {}

  @Post()
  join(
    @Param('sessionId') sessionId: string,
    @Body() body: { pseudo: string; avatar: string },
  ) {
    return this.playerService.create(sessionId, body.pseudo, body.avatar);
  }
}
```

### PlayerService — méthodes complètes

```typescript
// apps/backend/src/auth/player/player.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from '../entities/player.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PlayerService {
  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
  ) {}

  async create(sessionId: string, pseudo: string, avatar: string): Promise<Player> {
    const player = this.playerRepository.create({
      id: uuidv4(),  // UUID complet pour le joueur
      pseudo,
      avatar,
      sessionId,
    });
    return this.playerRepository.save(player);
  }

  findById(id: string): Promise<Player | null> {
    return this.playerRepository.findOne({ where: { id } });
  }

  findBySessionId(sessionId: string): Promise<Player[]> {
    return this.playerRepository.find({ where: { sessionId } });
  }

  // Appelé dans le gateway au moment du join WebSocket
  async updateSocketId(playerId: string, socketId: string): Promise<void> {
    await this.playerRepository.update(playerId, { socketId });
  }

  // Appelé dans handleDisconnect du gateway
  async clearSocketId(socketId: string): Promise<Player | null> {
    const player = await this.playerRepository.findOne({ where: { socketId } });
    if (player) {
      await this.playerRepository.update(player.id, { socketId: null });
    }
    return player;
  }
}
```

### app.module.ts — structure à adapter

```typescript
// apps/backend/src/app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Session } from './auth/entities/session.entity';
import { Player } from './auth/entities/player.entity';
// importer ici les entités spécifiques au jeu
import { AuthModule } from './auth/auth.module';
import { MonJeuModule } from './games/mon-jeu/mon-jeu.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: 'data.sqlite',
      entities: [Session, Player /* + entités du jeu */],
      synchronize: true, // auto-migration en dev, à désactiver en prod
    }),
    AuthModule,
    MonJeuModule,
  ],
})
export class AppModule {}
```

---

## Checklist avant de commencer le développement

- [ ] Définir les règles du jeu et le flux de jeu complet (états, transitions)
- [ ] Lister les entités base de données nécessaires (en plus de Session et Player)
- [ ] Lister tous les événements WebSocket (client → serveur et serveur → client)
- [ ] Définir les colonnes de config de la Session spécifiques au jeu
- [ ] Créer le projet avec la structure de dossiers ci-dessus
- [ ] Implémenter Session + Player + auth (copier depuis Faux-Culte, adapter si besoin)
- [ ] Implémenter le gateway WebSocket avec les événements obligatoires
- [ ] Tester le flux complet : créer session → rejoindre → jouer → résultats

---

## Intégration dans la plateforme — quand le jeu est prêt

Une fois le jeu développé en standalone et la migration de Faux-Culte terminée
(voir `../fauxculte-react/MIGRATION_PLATEFORME.md`), l'intégration se fait en 4 opérations.

### Prérequis

La plateforme doit avoir complété au minimum les étapes 1 à 5 de `MIGRATION_PLATEFORME.md`
(restructuration frontend, AuthContext, HubPage, restructuration backend, namespace WebSocket).

### Étape A — Copier le module frontend

```
spyfall/apps/frontend/src/games/spyfall/
  → platform/apps/frontend/src/games/spyfall/    (copie complète)
```

Rien d'autre à copier côté frontend : `AuthContext`, `HubPage`, `App.tsx`, `main.tsx`
appartiennent à la plateforme et ne sont pas dans le dossier du jeu.

**Vérifications après copie :**
- Les imports `useAuth()` dans les hooks/pages du jeu pointent vers `../../hub/AuthContext`
  (chemin relatif depuis `games/spyfall/`) — ajuster si nécessaire
- Le `socket.ts` du jeu se connecte à `http://localhost:3000/spyfall` — vérifier que
  l'URL est bien en dur ou via une variable d'environnement `VITE_API_URL`

### Étape B — Enregistrer les routes dans App.tsx de la plateforme

```tsx
// Ajouter dans platform/apps/frontend/src/App.tsx
import SpyfallHomePage from './games/spyfall/pages/HomePage';
import SpyfallLobbyPage from './games/spyfall/pages/LobbyPage';
// ... autres pages spyfall

<Route path="/spyfall" element={<SpyfallHomePage />} />
<Route path="/spyfall/session/:id/lobby" element={<SpyfallLobbyPage />} />
<Route path="/spyfall/session/:id/game" element={<SpyfallGamePage />} />
<Route path="/spyfall/session/:id/results" element={<SpyfallResultsPage />} />
```

### Étape C — Ajouter la carte spyfall dans HubPage

```tsx
// Dans platform/apps/frontend/src/hub/HubPage.tsx
// Ajouter une carte <GameCard> pointant vers /spyfall
```

### Étape D — Copier le module backend

```
spyfall/apps/backend/src/games/spyfall/
  → platform/apps/backend/src/games/spyfall/    (copie complète)
```

**Ne pas copier** le dossier `spyfall/apps/backend/src/auth/` — Session et Player
existent déjà dans la plateforme.

Enregistrer le module dans `platform/apps/backend/src/app.module.ts` :

```typescript
// Ajouter l'import du module
import { SpyfallModule } from './games/spyfall/spyfall.module';

// Ajouter les entités spyfall dans TypeOrmModule.forRoot({ entities: [...] })
// Ajouter SpyfallModule dans le tableau imports: [...]
```

### Étape E — Fusionner les types partagés

```
spyfall/shared/src/types.ts   → merger dans platform/shared/src/types.ts
spyfall/shared/src/events.ts  → merger dans platform/shared/src/events.ts
```

Risque de collision : si le jeu définit une interface `IGame` ou `ISession` au même nom
qu'un type existant, les préfixer : `ISpyfallGame`, `ISpyfallRole`, etc.

### Résumé des risques à vérifier

| Risque | Vérification |
|--------|-------------|
| Conflit de nom d'entité TypeORM | Vérifier que les entités spyfall ont des noms distincts (`SpyfallGame`, pas `Game`) |
| Import AuthContext mal résolu | Vérifier les chemins relatifs après copie dans `games/spyfall/` |
| URL WebSocket hardcodée | Utiliser `import.meta.env.VITE_API_URL \|\| 'http://localhost:3000'` dans socket.ts |
| Conflits de types dans shared/ | Préfixer les types ambigus avec le nom du jeu |

---

## Référence — projet Faux-Culte

Le projet de référence complet est disponible dans `../fauxculte-react/`.

Points d'attention utiles à consulter :
- `apps/backend/src/game/game.gateway.ts` — exemple complet de gateway avec timer, buzz, validation réponse
- `apps/frontend/src/store/gameStore.ts` — exemple de store Zustand avec état de jeu complet
- `apps/backend/src/session/session.service.ts` — création de session avec ID court UUID
- `shared/src/events.ts` — exemple d'enum d'événements WebSocket

Pour la migration de ce projet standalone vers la plateforme, consulter `../fauxculte-react/MIGRATION_PLATEFORME.md`.

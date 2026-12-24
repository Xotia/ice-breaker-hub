# Ajouter un nouveau jeu à la plateforme

Ce guide décrit, étape par étape, comment ajouter un nouveau jeu ice-breaker à
la plateforme **sans toucher au code des jeux existants**. On prend pour exemple
un jeu fictif nommé `mon-jeu`. Remplace ce nom partout par le tien
(en `kebab-case` pour les dossiers/namespaces/routes, en `PascalCase` pour les
classes NestJS et composants React).

La plateforme fournit déjà tout le socle partagé :

- **Identité joueur** (pseudo + avatar + `playerId` + `sessionId`) via `AuthContext` (frontend) et le module `auth/` (backend).
- **Isolation WebSocket** par namespace Socket.IO (`/fauxculte`, et bientôt `/mon-jeu`).
- **Composants UI partagés** (`GameCard`, `PlayerAvatar`).

Tu n'as donc qu'à écrire la logique propre à ton jeu et à le brancher aux points
d'extension décrits ci-dessous.

---

## 1. Arborescence à créer

### Frontend — `apps/frontend/src/games/mon-jeu/`

Reproduis la structure de `games/fauxculte/` :

```
apps/frontend/src/games/mon-jeu/
├── pages/          ← écrans du jeu (React Router)
├── components/     ← composants spécifiques au jeu
├── hooks/          ← ex: useSocketEvents.ts
├── store/          ← état du jeu (Zustand) — SANS l'identité joueur
└── services/       ← socket.ts (connexion au namespace du jeu)
```

> ⚠️ Ne stocke jamais l'identité joueur (`playerId`, `sessionId`, `pseudo`,
> `avatar`) dans le store du jeu. Elle vit dans `AuthContext` (voir §2).

### Backend — `apps/backend/src/games/mon-jeu/`

Reproduis la structure de `games/fauxculte/` :

```
apps/backend/src/games/mon-jeu/
├── entities/          ← entités TypeORM propres au jeu
├── <feature>/         ← un dossier par feature NestJS (service, controller, gateway, module)
│   ├── mon-jeu.service.ts
│   ├── mon-jeu.controller.ts   (optionnel — API REST)
│   ├── mon-jeu.gateway.ts      (WebSocket temps réel)
│   └── mon-jeu.module.ts
└── mon-jeu.module.ts  ← module racine du jeu, regroupe les sous-modules
```

Les entités **partagées** (`Session`, `Player`) restent dans `auth/entities/`.
Ne les redéclare pas — importe-les.

---

## 2. Consommer l'identité joueur (`AuthContext`)

L'identité est fournie côté frontend par le contexte
[`AuthContext`](../apps/frontend/src/hub/AuthContext.tsx), déjà monté au-dessus
de toute l'app dans [`main.tsx`](../apps/frontend/src/main.tsx). Tu n'as **rien à
wrapper** : consomme simplement le hook `useAuth()`.

```tsx
import { useAuth } from "../../../hub/AuthContext";

function MonJeuPage() {
  const { playerId, sessionId, pseudo, avatar, isHost, setIsHost } = useAuth();
  // ...
}
```

Valeurs exposées :

| Champ          | Type              | Description                                              |
| -------------- | ----------------- | -------------------------------------------------------- |
| `playerId`     | `string \| null`  | Id du joueur courant (persisté en `localStorage`)        |
| `sessionId`    | `string \| null`  | Id de la session courante                                |
| `pseudo`       | `string`          | Pseudo choisi par le joueur                              |
| `avatar`       | `string`          | Emoji (`"🎬"`) ou couleur hex (`"#e74c3c"`)              |
| `isHost`       | `boolean`         | Le joueur est-il l'hôte de la session ?                  |
| `setIdentity`  | fonction          | Enregistre l'identité (appelé à la création/join)        |
| `setIsHost`    | fonction          | Mis à jour depuis les events serveur                     |
| `clearIdentity`| fonction          | Réinitialise l'identité                                  |

Pour afficher un avatar, réutilise le composant partagé
[`PlayerAvatar`](../apps/frontend/src/components/shared/PlayerAvatar.tsx) — il
gère automatiquement les avatars emoji et les avatars couleur :

```tsx
import PlayerAvatar from "../../../components/shared/PlayerAvatar";

<PlayerAvatar avatar={avatar} size={28} />;
```

> La création/rejointe de session (POST `/sessions`, POST
> `/sessions/:id/players`, puis `setIdentity(...)`) est déjà gérée par la page
> d'entrée de Faux-Culte. Ton jeu peut soit réutiliser une session existante
> (le joueur arrive déjà identifié depuis le hub), soit refaire ce flux si ton
> jeu a sa propre notion de session. Inspire-toi de
> [`HomePage.tsx`](../apps/frontend/src/games/fauxculte/pages/HomePage.tsx).

---

## 3. Déclarer un namespace WebSocket propre

Chaque jeu **doit** utiliser son propre namespace Socket.IO pour éviter les
collisions d'events avec les autres jeux.

### Côté backend — la gateway

Dans `mon-jeu.gateway.ts`, déclare le namespace dans le décorateur
`@WebSocketGateway` (voir
[`game.gateway.ts`](../apps/backend/src/games/fauxculte/game/game.gateway.ts)) :

```typescript
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';

@WebSocketGateway({
  namespace: 'mon-jeu',
  cors: { origin: /^http:\/\/localhost:\d+$/ },
})
export class MonJeuGateway {
  @WebSocketServer() server: Server;

  constructor(
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
  ) {}

  @SubscribeMessage('join-session')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    await client.join(data.sessionId);
    // ... broadcast via this.server.to(data.sessionId).emit(...)
  }
}
```

Pour réutiliser l'identité partagée, injecte `PlayerService` et
`SessionService` (exportés par `PlayerModule` / `SessionModule`) et importe ces
modules dans ton module de feature (voir §5).

### Côté frontend — le service socket

Dans `services/socket.ts`, utilise la connexion commune, qui gère la
reconnexion (voir [`gameConnection.ts`](../apps/frontend/src/hub/gameConnection.ts)) :

```typescript
import { createGameConnection } from "../../../hub/gameConnection";

export const connection = createGameConnection("/mon-jeu");
export const socket = connection.socket;
```

Le lobby et la page de jeu appellent `connection.enter(playerId, sessionId)` et
affichent `<ConnectionOverlay connection={connection} />`. Le lobby affiche aussi
`<InvitePanel gamePath="/mon-jeu" code={sessionId} />` (code et QR code). Côté
serveur, `join-session` doit répondre `game-state-sync`.

---

### Déclarer le jeu (jeux en réseau)

**Règle : un code appartient au jeu qui l'a créé.** Un code d'un autre jeu saisi
sur un accueil mène dans la salle du bon jeu. Sans cette déclaration, un joueur
reste en salle d'attente quand la partie démarre.

1. Serveur : ajoute le jeu à `GAME_NAMES`
   ([`session-game.ts`](../apps/backend/src/auth/session/session-game.ts)) ;
   `POST /sessions` refuse (400) un jeu inconnu.
2. Serveur : dans `join-session`, juste après avoir trouvé la session, arrête-toi
   si `refuseOtherGame(client, session, "mon-jeu")`. Journalise connexion,
   coupure, départ et début de manche avec
   [`logGameEvent`](../apps/backend/src/auth/membership/game-log.ts). Là où la
   gateway avale une erreur (`guarded`), appelle `logGameError` (même fichier) :
   un refus normal est une `BadRequestException`, pas une `Error`. Ajoute aussi
   le jeu à `GAMES` de `apps/backend/src/common/client-report.ts`.
3. Front : ajoute le jeu à `GAMES`
   ([`games.ts`](../apps/frontend/src/hub/games.ts)) : ses avatars et la remise à
   zéro de son store. La salle d'attente est `/mon-jeu/session/:id/lobby`.
4. Front : la page d'entrée crée et rejoint avec
   [`useLobbyEntry("mon-jeu")`](../apps/frontend/src/hub/useLobbyEntry.ts).
5. Ajoute ton jeu à `e2e/jeu-de-la-session.spec.ts`.
6. Front : la salle d'attente a pour `<h1>` le nom du jeu, identique à celui de l'accueil, suivi de `<p className="tagline">Salle d'attente</p>`.

---

## 4. Enregistrer le jeu dans la `HubPage`

Ouvre [`HubPage.tsx`](../apps/frontend/src/hub/HubPage.tsx) et ajoute une entrée
dans le tableau `GAMES` :

```tsx
const GAMES: GameEntry[] = [
  {
    id: "fauxculte",
    title: "Faux-Culte",
    description: "Le quiz buzz des critiques de films cultes",
    emoji: "🎬",
    path: "/fauxculte",
    available: true,
  },
  {
    id: "mon-jeu",
    title: "Mon Jeu",
    description: "Description courte de mon jeu ice-breaker",
    emoji: "🎯",
    path: "/mon-jeu",
    available: true, // passe à false pour l'afficher en "Bientôt"
  },
];
```

La carte est rendue automatiquement via le composant partagé
[`GameCard`](../apps/frontend/src/components/shared/GameCard.tsx). Aucune autre
modification n'est nécessaire dans le hub.

### Déclarer les routes du jeu

Dans [`App.tsx`](../apps/frontend/src/App.tsx), ajoute les routes de ton jeu,
**préfixées par `/mon-jeu`** :

```tsx
import MonJeuHome from "./games/mon-jeu/pages/MonJeuHome";
// ... autres pages

<Route path="/mon-jeu" element={<MonJeuHome />} />
<Route path="/mon-jeu/session/:id/..." element={<...} />
```

Conventions :

- Toutes les routes du jeu commencent par `/mon-jeu`.
- La route racine du jeu (`/mon-jeu`) est sa page d'entrée.
- **Règle : bouton de retour au choix des jeux.** L'écran d'entrée du jeu
  (pseudo, création ou jonction d'une partie) affiche
  [`<BackToHubButton />`](../apps/frontend/src/hub/BackToHubButton.tsx) en
  **premier élément de la page, au-dessus du titre**. Libellé et style sont
  communs à tous les jeux (« ← Retour aux jeux », classe `.btn-back-hub`) : ne
  pas en créer de variante. Il mène toujours à `/`, y compris pour un joueur
  arrivé par un lien d'invitation, sans historique à remonter. Un e2e le vérifie
  pour chaque jeu dans `e2e/retour-accueil.spec.ts` : ajoute-y l'entrée de ton
  jeu (et sa variante `?code=` s'il se joue en réseau).
- **Règle : la même porte « Quitter » dans tous les jeux.** Tout écran d'une
  partie en cours (salle d'attente, chargement, manche) porte la porte commune
  en **premier élément de la page**, en haut à droite, avec au même rang dans
  tous les états de l'écran. Ne pas en créer de variante ni la positionner par
  dessus le contenu : à 320 px elle ne recouvre ni titre, ni chrono, ni carte,
  ni bandeau de reconnexion.
  - Jeu en réseau : [`<LeaveGameDoor />`](../apps/frontend/src/hub/GameExitControls.tsx)
    (événement `leave-game` avec accusé de réception). « Fin de la partie » reste
    un bouton de l'hôte, `<EndGameControl />`.
  - Jeu sur un seul appareil : [`<ExitDoor />`](../apps/frontend/src/hub/ExitDoor.tsx)
    avec `LOST_GAME_MESSAGE` ; « Oui » revient à l'accueil du jeu et remet la
    partie à zéro, sans son ni minuteur qui continue.
  - Pas de porte sur un écran que les joueurs touchent en jouant et où elle
    serait pressée par erreur (tour de Qui suis-je ?) ; sur un écran montré à
    tous, elle reste discrète et ne dévoile rien. Inutile sur un écran de
    résultats qui a déjà un bouton de sortie.
  - Un e2e par jeu vérifie « Oui » et « Non » : `e2e/porte-quitter.spec.ts`.
- La route catch-all `<Route path="*" element={<Navigate to="/" replace />} />`
  existante gère déjà les chemins inconnus.

---

## 5. Câbler les modules backend

### Module racine du jeu

Crée `apps/backend/src/games/mon-jeu/mon-jeu.module.ts` qui regroupe les
sous-modules du jeu (voir
[`fauxculte.module.ts`](../apps/backend/src/games/fauxculte/fauxculte.module.ts)) :

```typescript
import { Module } from '@nestjs/common';
import { MonJeuFeatureModule } from './mon-jeu/mon-jeu.module';

@Module({
  imports: [MonJeuFeatureModule],
  exports: [MonJeuFeatureModule],
})
export class MonJeuModule {}
```

### Module de feature

Dans le module de feature, enregistre tes entités, ta gateway, ton service, et
importe les modules `auth` dont tu as besoin (voir
[`game.module.ts`](../apps/backend/src/games/fauxculte/game/game.module.ts)) :

```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MaEntite } from '../entities/ma-entite.entity';
import { MonJeuService } from './mon-jeu.service';
import { MonJeuGateway } from './mon-jeu.gateway';
import { SessionModule } from '../../../auth/session/session.module';
import { PlayerModule } from '../../../auth/player/player.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([MaEntite]),
    SessionModule, // fournit SessionService
    PlayerModule, // fournit PlayerService
  ],
  providers: [MonJeuService, MonJeuGateway],
  exports: [MonJeuService],
})
export class MonJeuFeatureModule {}
```

### Enregistrer dans `app.module.ts`

Dans [`app.module.ts`](../apps/backend/src/app.module.ts) :

1. Importe les **entités** de ton jeu et ajoute-les au tableau `entities` de
   `TypeOrmModule.forRoot` (elles doivent y figurer pour que le schéma SQLite
   soit synchronisé).
2. Importe `MonJeuModule` et ajoute-le au tableau `imports`.

```typescript
import { MaEntite } from './games/mon-jeu/entities/ma-entite.entity';
import { MonJeuModule } from './games/mon-jeu/mon-jeu.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: 'data.sqlite',
      entities: [Session, Player, Card, Game, Turn, BuzzAttempt, MaEntite],
      synchronize: true,
    }),
    AuthModule,
    FauxculteModule,
    MonJeuModule,
  ],
})
export class AppModule {}
```

> `synchronize: true` crée/met à jour automatiquement les tables au démarrage :
> aucune migration manuelle n'est nécessaire en développement.

---

## 6. Vérification

1. Démarre la plateforme : `npm run dev` à la racine (frontend + backend).
2. Le backend démarre sans erreur (ton module et tes entités sont chargés).
3. Ouvre `http://localhost:5173` → la carte de ton jeu apparaît sur le hub.
4. Clique dessus → tu arrives sur `/mon-jeu`.
5. Le bouton « ← Retour aux jeux » ramène à `/`, y compris depuis `/mon-jeu?code=ABCDE`.
6. La connexion WebSocket s'établit bien sur le namespace `/mon-jeu` (vérifie
   dans l'onglet Réseau du navigateur, ou les logs Socket.IO) et n'interfère pas
   avec `/fauxculte`.

---

## Récapitulatif des points d'extension

| Point d'extension              | Fichier                                             | Action                                        |
| ------------------------------ | --------------------------------------------------- | --------------------------------------------- |
| Dossiers frontend              | `apps/frontend/src/games/mon-jeu/`                  | Créer pages/components/hooks/store/services   |
| Dossiers backend               | `apps/backend/src/games/mon-jeu/`                   | Créer entities + module(s) + gateway          |
| Identité joueur                | `useAuth()` depuis `hub/AuthContext`                | Consommer (ne rien wrapper)                   |
| Namespace WebSocket (back)     | `mon-jeu.gateway.ts`                                | `@WebSocketGateway({ namespace: 'mon-jeu' })` |
| Namespace WebSocket (front)    | `services/socket.ts`                                | `createGameConnection("/mon-jeu")`            |
| Jeu déclaré (code de partie)   | `session-game.ts` (back), `hub/games.ts` (front)    | Ajouter le jeu (voir §3)                      |
| Carte sur le hub               | `hub/HubPage.tsx`                                   | Ajouter une entrée dans `GAMES`               |
| Routes                         | `App.tsx`                                           | Ajouter les routes préfixées `/mon-jeu`       |
| Retour au choix des jeux       | page d'entrée du jeu                                | `<BackToHubButton />` au-dessus du titre      |
| Règles (bouton « i »)          | `hub/gameRules.ts`, `hub/GameTitle.tsx`             | Fournir le texte des règles ; titre en `<GameTitle>` (accueil et salle d'attente) |
| Câblage backend                | `app.module.ts`                                     | Ajouter entités + `MonJeuModule`              |

Aucun fichier de Faux-Culte ni du socle partagé (`auth/`, `AuthContext`,
composants partagés) n'a besoin d'être modifié — uniquement les deux points
d'enregistrement (`HubPage.tsx` / `App.tsx` côté front, `app.module.ts` côté
back).

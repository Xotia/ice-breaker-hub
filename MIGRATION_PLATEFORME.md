# Migration vers la plateforme multi-jeux ice-breaker

## Contexte du projet

Projet POC React/NestJS d'un jeu de société "Faux-Culte" (quiz buzz multijoueur temps réel).
L'objectif est de le transformer en **plateforme centralisant plusieurs jeux ice-breaker**, avec une page d'accueil commune et une identité partagée (pseudo + avatar), chaque jeu étant un module indépendant.

### Stack technique actuelle
- **Frontend** : React 19, React Router DOM v7, Zustand, Socket.IO Client, Vite, TypeScript
- **Backend** : NestJS 11, TypeORM, better-sqlite3, Socket.IO, TypeScript
- **Monorepo** : npm workspaces (`apps/frontend`, `apps/backend`, `shared/`)

### Structure actuelle simplifiée
```
fauxculte-react/
├── apps/
│   ├── frontend/src/
│   │   ├── pages/          ← HomePage, LobbyPage, GamePage, ResultsPage, HistoryPage
│   │   ├── components/     ← Buzzer, Timer
│   │   ├── hooks/          ← useSocketEvents.ts
│   │   ├── services/       ← socket.ts (singleton Socket.IO)
│   │   ├── store/          ← gameStore.ts (Zustand, contient aussi l'identité joueur)
│   │   └── App.tsx         ← Routes: / /session/:id/lobby /session/:id/game ...
│   └── backend/src/
│       ├── entities/       ← Card, Session, Player, Game, Turn, BuzzAttempt
│       ├── card/           ← CardModule (données cartes)
│       ├── session/        ← SessionModule (CRUD sessions)
│       ├── player/         ← PlayerModule (CRUD joueurs)
│       ├── game/           ← GameModule + GameGateway (logique jeu + WebSocket)
│       └── app.module.ts
└── shared/src/
    ├── types.ts            ← ICard, IPlayer, ISession, IGame, ITurn, IBuzzAttempt, IScore
    └── events.ts
```

### Mécanisme d'identité actuel
- Pas d'auth : pseudo + avatar saisis à la HomePage
- `playerId` et `sessionId` stockés dans `localStorage`
- Zustand `gameStore.ts` contient à la fois l'identité ET l'état du jeu

### Routes actuelles
```
/                              → HomePage (créer/rejoindre session)
/session/:id/lobby             → LobbyPage
/session/:id/game              → GamePage
/session/:id/game/:gameId/results → ResultsPage
/session/:id/history           → HistoryPage
```

### WebSocket actuel
- Gateway NestJS sans namespace (namespace par défaut `/`)
- Events émis par le client : `join-session`, `update-config`, `game-start`, `reveal-card`, `buzz`, `submit-answer`
- Events émis par le serveur : `player-joined`, `player-left`, `card-revealed`, `timer-tick`, `player-buzzed`, `answer-correct`, `answer-wrong`, `turn-ended`, `game-ended`, `config-updated`

---

## Cible architecturale

```
ice-breaker-hub/   (renommage optionnel du dossier racine)
├── apps/
│   ├── frontend/src/
│   │   ├── hub/                  ← NOUVEAU : HubPage + AuthContext
│   │   ├── games/
│   │   │   ├── fauxculte/        ← Faux-Culte déplacé ici
│   │   │   │   ├── pages/
│   │   │   │   ├── components/
│   │   │   │   ├── hooks/
│   │   │   │   ├── store/
│   │   │   │   └── services/
│   │   │   └── [futur-jeu]/      ← Pattern à reproduire
│   │   ├── components/shared/    ← Composants réutilisables entre jeux
│   │   └── App.tsx               ← Routes prefixées /fauxculte/*
│   └── backend/src/
│       ├── auth/                 ← NOUVEAU : session + player découplés
│       ├── games/
│       │   ├── fauxculte/        ← card, game, gateway déplacés ici
│       │   └── [futur-jeu]/
│       └── app.module.ts
└── shared/src/
    ├── types.ts                  ← Types communs (IPlayer, ISession) conservés
    └── events.ts
```

---

## Plan de migration — 1 étape = 1 session Claude

---

### Étape 1 — Restructuration des dossiers frontend (déplacement fichiers)

**Objectif** : Déplacer les fichiers Faux-Culte dans `games/fauxculte/` sans modifier leur contenu.

**Fichiers à déplacer** :
```
apps/frontend/src/pages/          → apps/frontend/src/games/fauxculte/pages/
apps/frontend/src/components/     → apps/frontend/src/games/fauxculte/components/
apps/frontend/src/hooks/          → apps/frontend/src/games/fauxculte/hooks/
apps/frontend/src/store/          → apps/frontend/src/games/fauxculte/store/
apps/frontend/src/services/       → apps/frontend/src/games/fauxculte/services/
```

**Fichiers à NE PAS déplacer** :
- `apps/frontend/src/App.tsx` (sera modifié à l'étape 3)
- `apps/frontend/src/main.tsx`
- `apps/frontend/src/index.css`

**Tâches** :
1. Créer l'arborescence `apps/frontend/src/games/fauxculte/`
2. Déplacer les dossiers listés ci-dessus
3. Mettre à jour tous les imports relatifs dans les fichiers déplacés (les imports entre eux changent de profondeur)
4. Vérifier que `npm run dev` démarre sans erreur TypeScript

**Résultat attendu** : L'app fonctionne exactement comme avant, les fichiers sont juste dans un nouveau chemin.

---

### Étape 2 — Extraction de l'AuthContext frontend

**Objectif** : Extraire l'identité joueur (pseudo, avatar, playerId, sessionId) du `gameStore.ts` vers un `AuthContext` React partagé au niveau de la plateforme.

**Contexte** :
- Actuellement `gameStore.ts` (Zustand) contient à la fois l'identité (`playerId`, `sessionId`, `isHost`) et l'état du jeu
- `playerId` et `sessionId` sont lus depuis `localStorage` à l'initialisation du store
- La `HomePage` appelle `setIdentity(playerId, sessionId)` après création/join de session

**Fichiers concernés** :
- `apps/frontend/src/games/fauxculte/store/gameStore.ts` ← retirer les champs identité
- `apps/frontend/src/games/fauxculte/pages/HomePage.tsx` ← sera migré vers HubPage à l'étape 3, pour l'instant adapter l'appel setIdentity
- `apps/frontend/src/games/fauxculte/hooks/useSocketEvents.ts` ← consomme `playerId`, `sessionId`, `isHost`

**Tâches** :
1. Créer `apps/frontend/src/hub/AuthContext.tsx` :
   - State : `playerId: string | null`, `sessionId: string | null`, `pseudo: string`, `avatar: string`
   - Persistance dans `localStorage` (clés : `playerId`, `sessionId`, `pseudo`, `avatar`)
   - Exposer `setIdentity(playerId, sessionId, pseudo, avatar)` et `clearIdentity()`
   - Hook `useAuth()` pour consommer le contexte
2. Retirer de `gameStore.ts` : `playerId`, `sessionId`, `isHost`, `setIdentity`
3. Adapter `useSocketEvents.ts` pour lire `playerId`/`sessionId` depuis `useAuth()` au lieu du store
4. Adapter tous les endroits dans les pages Faux-Culte qui lisaient `playerId`/`sessionId` depuis le store
5. Wrapper `App.tsx` avec `<AuthProvider>` dans `main.tsx`
6. Vérifier que le jeu fonctionne de bout en bout

**Résultat attendu** : L'identité joueur est dans un contexte partagé, le gameStore ne contient plus que l'état du jeu en cours.

---

### Étape 3 — Création de la HubPage et refactoring des routes

**Objectif** : Ajouter une page d'accueil plateforme et préfixer toutes les routes Faux-Culte avec `/fauxculte`.

**Contexte** :
- La `HomePage` actuelle fait à la fois "accueil plateforme" ET "créer/rejoindre une session Faux-Culte"
- Elle doit être scindée : une `HubPage` générique + une page d'entrée Faux-Culte
- Les routes passent de `/session/:id/...` à `/fauxculte/session/:id/...`

**Fichiers concernés** :
- `apps/frontend/src/App.tsx` ← refactoring des routes
- `apps/frontend/src/games/fauxculte/pages/HomePage.tsx` ← devient page d'entrée Faux-Culte (sans le bloc choix de jeu)
- Créer `apps/frontend/src/hub/HubPage.tsx`

**Tâches** :
1. Créer `apps/frontend/src/hub/HubPage.tsx` :
   - Affiche les jeux disponibles sous forme de cartes cliquables
   - Carte "Faux-Culte" → navigate vers `/fauxculte`
   - Carte placeholder "Prochain jeu" (grisée, disabled)
2. Mettre à jour `App.tsx` :
   ```
   /                          → HubPage
   /fauxculte                 → FauxcultePage (ancienne HomePage)
   /fauxculte/session/:id/lobby    → LobbyPage
   /fauxculte/session/:id/game     → GamePage
   /fauxculte/session/:id/game/:gameId/results → ResultsPage
   /fauxculte/session/:id/history  → HistoryPage
   ```
3. Mettre à jour tous les appels `navigate()` dans les pages Faux-Culte pour utiliser le nouveau préfixe `/fauxculte`
4. Mettre à jour tous les liens `<Link>` dans les pages Faux-Culte
5. Vérifier que la navigation complète fonctionne (hub → fauxculte → lobby → game → results)

**Résultat attendu** : La plateforme a une page d'accueil, Faux-Culte est accessible via `/fauxculte`, tout le flux de jeu fonctionne.

---

### Étape 4 — Restructuration des dossiers backend (déplacement fichiers)

**Objectif** : Déplacer les modules NestJS dans `games/fauxculte/` et créer le module `auth/` partagé.

**Structure cible** :
```
apps/backend/src/
├── auth/
│   ├── session/        ← déplacé depuis src/session/
│   ├── player/         ← déplacé depuis src/player/
│   └── auth.module.ts  ← NOUVEAU : regroupe SessionModule + PlayerModule
├── games/
│   └── fauxculte/
│       ├── card/       ← déplacé depuis src/card/
│       ├── game/       ← déplacé depuis src/game/
│       ├── entities/   ← Game, Turn, BuzzAttempt, Card (Session et Player restent dans auth/)
│       └── fauxculte.module.ts ← NOUVEAU
└── shared/
    └── entities/       ← Session, Player (partagés entre jeux)
```

**Tâches** :
1. Créer `apps/backend/src/auth/` et y déplacer `session/` et `player/`
2. Créer `apps/backend/src/auth/auth.module.ts` qui importe `SessionModule` et `PlayerModule`
3. Créer `apps/backend/src/games/fauxculte/` et y déplacer `card/` et `game/`
4. Créer `apps/backend/src/games/fauxculte/fauxculte.module.ts` qui importe `CardModule` et `GameModule`
5. Déplacer les entités : `Session` et `Player` → `auth/entities/`, `Card`/`Game`/`Turn`/`BuzzAttempt` → `games/fauxculte/entities/`
6. Mettre à jour tous les imports dans les fichiers déplacés
7. Mettre à jour `app.module.ts` pour importer `AuthModule` et `FauxculteModule` au lieu des modules individuels
8. Vérifier que `npm run dev` démarre sans erreur et que l'API répond

**Résultat attendu** : Backend restructuré, l'application fonctionne identiquement, les modules sont isolés par domaine.

---

### Étape 5 — Namespace WebSocket Faux-Culte

**Objectif** : Isoler le WebSocket de Faux-Culte dans son propre namespace `/fauxculte` pour éviter les collisions avec les futurs jeux.

**Contexte** :
- Actuellement le `GameGateway` utilise le namespace par défaut `/`
- Le client `socket.ts` se connecte à `http://localhost:3000` sans namespace
- Chaque futur jeu devra avoir son propre namespace WebSocket

**Fichiers concernés** :
- `apps/backend/src/games/fauxculte/game/game.gateway.ts` ← ajouter `namespace: 'fauxculte'`
- `apps/frontend/src/games/fauxculte/services/socket.ts` ← changer l'URL de connexion

**Tâches** :
1. Dans `game.gateway.ts`, modifier le décorateur :
   ```typescript
   @WebSocketGateway({ namespace: 'fauxculte', cors: { origin: '*' } })
   ```
2. Dans `socket.ts` frontend, changer l'URL :
   ```typescript
   io('http://localhost:3000/fauxculte', { ... })
   ```
3. Vérifier que la connexion WebSocket s'établit correctement
4. Tester le flux complet : join-session → game-start → buzz → submit-answer → game-ended

**Résultat attendu** : WebSocket Faux-Culte sur `/fauxculte`, prêt à accueillir un second jeu sur `/autre-jeu` sans conflit.

---

### Étape 6 — Polish HubPage et composants partagés

**Objectif** : Finaliser l'UI de la plateforme et identifier les composants réutilisables pour les futurs jeux.

**Tâches** :
1. Design `HubPage` : affichage soigné des cartes de jeux (icône, titre, description, statut)
2. Créer `apps/frontend/src/components/shared/` avec :
   - `PlayerAvatar.tsx` (l'avatar est utilisé dans tous les jeux)
   - `GameCard.tsx` (carte de jeu sur la HubPage)
3. Vérifier l'affichage du pseudo/avatar courant sur la HubPage (depuis `AuthContext`)
4. Ajouter un lien retour "← Hub" sur la page d'entrée Faux-Culte
5. Tester le parcours complet utilisateur : hub → fauxculte → créer session → jouer → résultats → retour hub

**Résultat attendu** : Plateforme visuellement cohérente, composants partagés identifiés et extraits.

---

### Étape 7 — Documentation pattern "ajouter un nouveau jeu"

**Objectif** : Rédiger le guide pour créer un nouveau jeu ice-breaker sur la plateforme.

**Tâches** :
1. Créer `docs/NOUVEAU_JEU.md` décrivant :
   - Arborescence à créer (frontend `games/mon-jeu/`, backend `games/mon-jeu/`)
   - Comment consommer `AuthContext` (playerId, sessionId, pseudo, avatar)
   - Comment déclarer un namespace WebSocket propre
   - Comment enregistrer le jeu dans la `HubPage`
   - Comment ajouter le module dans `app.module.ts`
2. Vérifier la cohérence avec la structure finale du projet

**Résultat attendu** : Un développeur peut ajouter un nouveau jeu en suivant le guide sans toucher au code existant.

---

## Ordre recommandé et dépendances

```
Étape 1 (déplacement frontend)
    ↓
Étape 2 (AuthContext)
    ↓
Étape 3 (HubPage + routes)
    ↓
Étape 4 (restructuration backend)    ← peut se faire en parallèle avec étapes 2-3
    ↓
Étape 5 (namespace WebSocket)
    ↓
Étape 6 (polish UI)
    ↓
Étape 7 (documentation)
```

> Les étapes 1, 2, 3 sont purement frontend et peuvent avancer indépendamment de l'étape 4 (backend).
> L'étape 5 nécessite que les étapes 3 ET 4 soient terminées.

---

## Informations utiles pour chaque session Claude

- **Démarrer le projet** : `npm run dev` à la racine (lance frontend + backend en parallèle via `concurrently`)
- **Frontend** : port 5173 (Vite), **Backend** : port 3000 (NestJS)
- **Base de données** : SQLite fichier `apps/backend/data.sqlite`, schéma auto-synchronisé au démarrage
- **Types partagés** : `shared/src/types.ts` et `shared/src/events.ts`
- **Pas d'auth JWT** : l'identité repose uniquement sur `playerId` en localStorage + validation backend par sessionId

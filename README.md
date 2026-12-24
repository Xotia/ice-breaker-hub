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
- La nuit dure 2 minutes par défaut ; l'hôte choisit 1 min, 1 min 30, 2 min ou
  3 min en salle d'attente. `WHEN_I_DREAM_NIGHT_MS`, si définie, impose sa durée
  en ms (8000 dans les tests e2e).
- Les cartes sont dans `apps/when-i-dream/server/data/*.json`.

## Prérequis

- Node.js 22 ou 24 (LTS), avec npm. Pas Node 20 : la base de données
  (`better-sqlite3`) n'a pas de binaire prêt à l'emploi pour cette version, et
  l'installation réclamerait alors des outils de compilation.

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

`npm run test:soiree` (à part, après `npm run build`) joue cinq parties à
8 joueurs sur plusieurs navigateurs. La première fois :
`npx playwright install chromium firefox webkit` (et, sous Linux,
`sudo npx playwright install-deps firefox webkit`).

## Déploiement

Sur le NAS, dans `/volume1/projects/ice-breaker-hub` :

```bash
sudo docker compose up -d --build
```

Ce dossier est aussi celui de la machine de dev : c'est la branche et les
fichiers présents qui sont déployés. `git pull` n'est utile que pour un code
poussé depuis une autre machine. Les parties en cours sont effacées.

L'appli répond sur `http://<adresse du NAS>:3080`, santé sur `/health`. Ce port
reste sur le Wi-Fi de la maison : ne jamais l'exposer sur Internet. Pour jouer à
distance, voir « Jouer à distance ».

| Variable | Défaut | Rôle |
|---|---|---|
| `HUB_PORT` | 3080 | Port sur le NAS (`compose.yml`) |
| `PORT` | 3000 | Port du serveur |
| `DATABASE_PATH` | `data.sqlite` | Fichier SQLite |
| `CORS_ORIGINS` | réseau local | Origines autorisées, séparées par des virgules |
| `PUBLIC_ACCESS_KEY` | aucune | Clé du lien d'accès à distance (32 caractères au moins), dans `.env` |
| `PUBLIC_PORT` | 3001 | Port public, derrière le portail ; ouvert seulement avec la clé |
| `JOURNAL_DIR` | aucun (`/journal` dans l'image) | Dossier du journal sur disque |

## Journal (en cas de bug)

Le serveur écrit une ligne par événement, à la fois dans `docker compose logs`
et dans des fichiers gardés d'un déploiement à l'autre (volume `journal`).

```
<heure UTC> <niveau> <jeu> <code de partie> <événement> <début d'identifiant> <détail>
```

Niveaux : `info` (démarrage, connexion, coupure, départ, manche), `refus`
(action refusée normalement, par exemple « Le chrono se règle en salle
d'attente » ; When I Dream n'en écrit pas), `erreur` (panne du serveur, avec la
pile), `navigateur` (panne sur un téléphone : message, pile, page, navigateur).
L'heure est en UTC : une heure de moins qu'à Paris en hiver.

Sur le NAS, dans `/volume1/projects/ice-breaker-hub` :

```bash
# Les pannes, en direct ou depuis le dernier déploiement
sudo docker compose logs hub | grep -E ' (erreur|navigateur) '
# Le fichier en cours (l'historique survit aux redéploiements)
sudo docker compose exec hub cat /journal/journal.log
# Tout copier dans le dossier ./journal-copie (à supprimer ensuite)
sudo docker compose cp hub:/journal ./journal-copie
# Vider
sudo docker compose exec hub sh -c 'rm -f /journal/journal*.log'
```

`journal.log` est le plus récent, puis `journal.1.log` à `journal.4.log` : 5
fichiers de 2 Mo au plus, les plus vieux sont écrasés. `docker compose down -v`
efface aussi ce volume.

**Ce qu'il contient** : jeu, code de partie, 8 caractères de l'identifiant d'un
joueur, type d'erreur, pile, chemin de la page sans ce qui suit `?` ou `#`,
version du navigateur. **Ce qu'il ne contient pas** : pseudo, rôle, mot, lieu,
thème, clé d'accès, cookie, en-têtes, adresse IP, requêtes SQL. Dans un message
d'erreur, ce qui est entre guillemets ou accolades est remplacé par `…`. Un
message qui citerait une saisie sans guillemets passerait : relire avant de
transmettre le journal.

Un envoi depuis un navigateur est limité (5 par page, 10 par minute et par
adresse, 60 au total) ; au-delà d'un débit fixé par niveau, les lignes sont
abandonnées.

## Jouer à distance (Tailscale Funnel)

Funnel publie un second port de l'appli, derrière un portail : sans le lien
d'accès, rien ne répond à part `/health`. Le port 3080 ne change pas. Toute
personne qui a le lien peut entrer et le transmettre.

Toutes les commandes se lancent sur le NAS, dans `/volume1/projects/ice-breaker-hub`.

### 1. Créer la clé (une fois)

```bash
(umask 077; printf 'PUBLIC_ACCESS_KEY=%s\n' "$(openssl rand -hex 32)" > .env)
```

La commande remplace un `.env` existant. Ce fichier n'est ni versionné ni copié
dans l'image.

### 2. Déployer

```bash
sudo docker compose up -d --build
sudo docker compose logs hub | grep -i "port public"
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3081/sessions
```

Attendu : « Port public ouvert sur 3001. », puis `401`.

### 3. Publier

```bash
sudo docker exec tailscale_tailscale-1 tailscale funnel --bg --https=10000 http://127.0.0.1:3081
sudo docker exec tailscale_tailscale-1 tailscale funnel status
```

Ne viser que le port 3081, jamais 3080 : celui-ci n'a pas de portail. `status`
doit montrer 10000 en plus de 443 (Jellyfin) et 8443 (Aimant), inchangés.

### 4. Envoyer le lien

```
https://dxp2800-5e60.tail8e0bb4.ts.net:10000/#cle=<la clé de .env>
```

Vérifier d'abord depuis un téléphone en 4G : sans `#cle=…`, un message demande
le lien ; avec, l'accueil s'ouvre. La session dure 30 jours par appareil.

Depuis l'accès public, **l'invitation d'une partie suffit** : le QR code et les
boutons Copier, WhatsApp, SMS ou Partager donnent un lien qui contient la clé.
Qui le reçoit ou le scanne entre dans l'appli, avec le code déjà rempli, et garde
l'accès 30 jours. **Qui a une invitation a donc l'accès** : ne la publier nulle
part, et changer la clé après la soirée si elle a circulé.

L'invitation reprend l'adresse de celui qui invite : un hôte sur le Wi-Fi donne
une adresse locale, inutilisable à distance. Avec des joueurs à distance, l'hôte
passe par le lien public, même à la maison. Ajouter un appel vocal ou vidéo à
côté.

### Retirer (après la soirée)

```bash
sudo docker exec tailscale_tailscale-1 tailscale funnel --https=10000 off
sudo docker exec tailscale_tailscale-1 tailscale funnel status
```

Ne jamais utiliser `funnel reset` : il efface aussi Jellyfin et Aimant.

### Changer la clé

Refaire 1, puis `sudo docker compose up -d` (et non `restart`, qui ne relit pas
`.env`). Tous les appareils sont déconnectés, et les parties en cours effacées.

## Secours sur le PC (Windows, sans Docker)

Si le NAS tombe, le PC sert toute l'appli, sur le même Wi-Fi que les invités.

### Avant la soirée (avec Internet)

1. Installer Node.js 22 ou 24 LTS depuis <https://nodejs.org>.
2. Ouvrir l'« Invite de commandes » dans le dossier du projet, à jour.
3. `npm ci`
4. `npm run build`
5. Faire un essai complet (ci-dessous). Une fois ces étapes faites, le
   lancement ne demande plus Internet. Après un `git pull`, refaire 3 et 4.

### Lancer

1. `npm start`, et laisser la fenêtre ouverte. Ctrl+C arrête le serveur.
2. Trouver l'adresse du PC : `ipconfig`, ligne « Adresse IPv4 » de la carte
   Wi-Fi (par exemple `192.168.1.20`).
3. Donner aux invités `http://192.168.1.20:3000` (avec `http`, pas `https`).
4. Sur le PC aussi, ouvrir les jeux avec cette adresse et non `localhost` :
   sinon le QR code et les liens de partage ne s'affichent pas.

Si le port 3000 est déjà pris : `set "PORT=3080"`, puis `npm start`, et
remplacer 3000 par 3080 dans l'adresse et dans le pare-feu.

### Pare-feu Windows

Le Wi-Fi de la maison doit être en réseau « privé » (Paramètres, Réseau et
Internet, propriétés du Wi-Fi). Au premier `npm start`, Windows peut demander
s'il faut autoriser Node.js : cocher « Réseaux privés » seulement. Sans
question ni accès depuis un téléphone, ajouter la règle dans une invite de
commandes ouverte en administrateur :

```bat
netsh advfirewall firewall add rule name="Ice-Breaker" dir=in action=allow protocol=TCP localport=3000 profile=private
```

Vérifier depuis un téléphone que `http://<adresse du PC>:3000/health` affiche
`{"status":"ok"}`. Pendant la soirée, régler le PC pour qu'il ne se mette pas
en veille (secteur branché).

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

- [docs/PLAN_TESTS_MANUELS.md](docs/PLAN_TESTS_MANUELS.md) — essais à faire à
  la main avant la soirée
- [docs/NOUVEAU_JEU.md](docs/NOUVEAU_JEU.md) — comment ajouter un nouveau jeu
  au hub
- [docs/UNDERCOVER_RULES.md](docs/UNDERCOVER_RULES.md) — règles du jeu
  Undercover
- [docs/RANK_KING_RULES.md](docs/RANK_KING_RULES.md) — règles du jeu Rank King
- [docs/BLIND_TEST_RULES.md](docs/BLIND_TEST_RULES.md) — règles du jeu Blind Test

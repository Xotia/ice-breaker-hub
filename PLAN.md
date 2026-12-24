---
slug: ice-breaker
commande_test: "npm test"
commande_deploiement: "git pull && sudo docker compose up -d --build"
valide: oui
maj: 2026-12-17
---

# Ice-Breaker — plan

> Statuts possibles : `à faire`, `en cours`, `validée`, `échouée`.
> Une session neuve par étape, qui lit `BESOIN.md`, l'étape et ses fichiers.
>
> **Scène d'usage (Q11) vraie dès l'étape 4**, avec quatre jeux.
> **Faux-Culte en standby** depuis le 9 décembre (E6, voir `BESOIN.md`) :
> retiré de l'étape 3 bis, sans étape planifiée.
> **Retard** : on retire d'abord Une famille en or, puis Blind Test, puis
> Qui suis-je. Aucun nouveau jeu après le 27 décembre. Un jeu retiré est reporté
> après la soirée : le projet n'est terminé qu'avec les 10 jeux opérationnels.

## Étape 1 — Revue des cinq jeux existants

- **Statut** : validée (2026-12-08)
- **Échéance** : 9 décembre
- **Exigences** : E4, E5, E6, E7, E8 (constat, aucune correction)
- **Prérequis** : code sauvegardé. Undercover, Tout Pile et presque tout
  When I Dream ne sont pas commités ; ce dépôt n'a pas de distant. Comparer
  avec les dossiers `ice-breaker`, `spyfall` et `when-i-dream` du NAS et garder
  la version la plus récente. Y chercher aussi le front partiel de Time's Up.
- **Livrable** : `docs/rapports/<date>-revue-jeux.md`. Par jeu : verdict
  (fonctionnel, à corriger, cassé), bugs reproduits, contenu disponible,
  nombre de joueurs, reste à faire classé en bloquant pour le 31 ou confort.
- **Tests** : une partie complète par jeu, en 375 px, avec au moins 3 joueurs
  simulés (5 pour When I Dream), puis un lobby et un début de partie à 8,
  chacun dans son contexte de navigateur :
  l'identité est dans `localStorage`, deux onglets la partagent. Dans chaque
  partie en réseau : couper puis rétablir la connexion d'un joueur, recharger
  la page d'un autre, faire partir l'hôte. Tests existants des deux dépôts.
  Manuel (Kévin) : une partie d'Undercover avec de vrais téléphones
  (fait le 2026-12-08, tout a fonctionné).
- **Points déjà relevés dans le code, à confirmer en jeu** :
  - Spyfall et Undercover écoutent `reconnect` sur le socket. Avec
    socket.io-client 4, cet événement n'est émis que par le Manager : le
    joueur reconnecté ne rejoint pas sa partie.
  - Faux-Culte appelle `http://localhost:3000` en dur dans `HomePage.tsx` et
    `HistoryPage.tsx` : impossible de créer ou rejoindre depuis un téléphone.
  - Tout Pile n'a que 18 questions, Faux-Culte 30 cartes.
- **Fichiers** : `apps/frontend/src/games/`, `apps/backend/src/games/`,
  `E:/source/when-I-dream` (`README.md`, `docs/rules/RULES.md`)

## Étape 2 — Socle : une adresse, déployée

- **Statut** : validée (2026-12-09)
- **Échéance** : 12 décembre
- **Exigences** : E1, E2, E3
- **Prérequis** : étape 1 validée ; plan ajusté selon la revue, puis
  contrôle de cohérence R15 sans écart bloquant ; dépôt GitHub privé créé et
  poussé par Kévin
- **Livrable** : le backend sert aussi le front, sur un seul port ; `/health` ;
  déploiement en une commande à l'emplacement cible ; reconnexion commune à
  tous les jeux (rejoindre à chaque `connect`) ; QR code pour rejoindre, qui
  ouvre la partie avec le code déjà rempli ; bouton « Copier » du code qui
  marche en `http` (le presse-papiers du navigateur exige `https`), avec un
  message si la copie échoue ; partage du lien de la partie (partage natif
  du téléphone en `https`, liens WhatsApp et SMS en `http`), ajouté le
  09/12 à la demande de Kévin ; `npm test` à la racine. Plus aucune adresse
  `localhost` en dur dans Faux-Culte (`HomePage.tsx`, `HistoryPage.tsx`).
  S'inspirer de When I Dream pour la reconnexion (`useSocketConnection.ts`).
- **Sur le NAS** : nouveau dossier `/volume1/projects/ice-breaker-hub`, sans
  toucher à l'ancien `ice-breaker`. Le port 3000 est réservé à
  taches-menageres : en prendre un autre, vérifié libre.
- **Décisions à consigner** (R9, `docs/decisions/`) : stack, adresse unique,
  place du serveur de When I Dream.
- **Tests** : `/health` répond à l'emplacement cible ; e2e : un joueur coupé
  30 s retrouve sa partie sans recharger, dans Undercover et Spyfall ; créer et
  rejoindre une partie de Faux-Culte sans accès à `localhost`. Manuel (Kévin) : rejoindre par le
  Wi-Fi de la maison, verrouiller le téléphone 2 minutes, reprendre. Faux-Culte
  n'est plus essayé sur téléphone (standby).
- **Fichiers** : `apps/backend/src/main.ts`, `apps/backend/src/common/cors.ts`,
  `apps/frontend/vite.config.ts`, `apps/frontend/src/games/*/services/`,
  `package.json`, `Dockerfile`, `compose.yml`

## Étape 3 — Undercover, fin de partie et départs

- **Statut** : validée (2026-12-10)
- **Échéance** : 14 décembre
- **Exigences** : E4, E17 (Undercover)
- **Prérequis** : étape 2 validée
- **Livrable** : Undercover à l'oral, avec 80 paires de mots ; « Fin de la
  partie » et « Quitter la partie » dans Undercover, avec un mécanisme commun
  que les autres jeux en réseau du hub réutilisent.
- **Undercover à l'oral** (à faire en premier) :
  - retirer le champ de saisie, les textes d'indices et la case « Mode En
    Ligne » ; garder l'ordre de parole et « Passer au vote » ;
  - retirer aussi le mode écrit du serveur et du contrat partagé (l'ancien code
    reste dans le commit `d51c50d`). Cela supprime le blocage de la revue
    quand un joueur part en mode écrit ;
  - garder « Passer au vote » chez l'hôte éliminé : aujourd'hui le bouton
    disparaît et, dès 4 joueurs, la manche peut rester bloquée ;
  - garder la révélation du rôle à l'élimination et la devinette de Mr. White,
    seule saisie de la manche ;
  - mettre à jour `docs/UNDERCOVER_RULES.md`.
- **Fin de la partie et Quitter** (règles communes, appliquées ici à
  Undercover) :
  - « Fin de la partie », hôte seulement, à tout moment de la partie, avec
    confirmation : tout le monde voit le classement final, puis revient à
    l'accueil. Une manche en cours est annulée, sans points ;
  - « Quitter la partie », pour tous, avec confirmation : le joueur est retiré
    de la partie. Aujourd'hui, quitter le lobby d'Undercover ne fait que
    couper la connexion : le joueur reste inscrit et reçoit un rôle ;
  - un départ en pleine manche d'Undercover compte comme une élimination : la
    victoire est recalculée, et le vote se termine si on n'attendait que lui.
    Mr. White parti ne devine pas ;
  - à moins de 3 joueurs dans Undercover et Spyfall : fin de la partie ;
  - l'hôte qui quitte passe la main au joueur suivant, dans l'ordre d'arrivée,
    parmi les connectés. Le nouvel hôte en est averti ;
  - une simple coupure (écran verrouillé) ne retire pas le joueur. L'hôte
    garde son rôle 60 s avant de le céder ; aujourd'hui il le perd aussitôt.
- **Tests** : e2e d'une partie complète ; l'hôte quitte en pleine partie, le
  suivant prend la main et la partie continue ; l'hôte coupé moins de 60 s
  reste hôte ; un joueur quitte et n'est plus dans la manche suivante ; « Fin de
  la partie » mène tout le monde au classement ; aucun champ de saisie pendant
  les indices ; à 5 joueurs, l'hôte est éliminé au premier tour et la manche va
  jusqu'aux résultats. Manuel (Kévin) : relire les mots ajoutés, une manche à
  l'oral.
- **Fichiers** : le rapport de revue, `apps/*/src/games/undercover/`,
  `apps/backend/src/auth/`, `shared-undercover/src/`, `docs/UNDERCOVER_RULES.md`

## Étape 3 bis — Spyfall et Tout Pile

- **Statut** : validée (2026-12-17)
- **Échéance** : 16 décembre
- **Exigences** : E5, E7, E17 (Spyfall)
- **Prérequis** : étape 3 validée
- **Livrable** : « Fin de la partie » et « Quitter la partie » selon les règles
  de l'étape 3 pour Spyfall ; Spyfall à 25 lieux ; Tout Pile à 60 questions
  sourcées au moins. Faux-Culte en est retiré (standby) ; à sa reprise, il
  faudra : partie retrouvée après un rechargement, départ du maître de jeu
  géré, réponses acceptées sans tenir compte des accents, de la ponctuation,
  des articles et des petites fautes, fin et départs selon l'étape 3.
- **Retour à l'accueil depuis l'écran d'entrée d'un jeu** (demande de Kévin
  le 10/12) : sur l'écran du pseudo, de la création ou de la jonction d'une
  partie, rien ne ramène au choix des jeux. Ajouter un bouton visible de
  retour à l'accueil sur cet écran dans tous les jeux du hub, avec le même
  libellé et la même place partout, et en faire une règle pour les jeux
  suivants (`docs/NOUVEAU_JEU.md`). Constat au 10/12 : Spyfall
  (`spyfall/pages/HomePage.tsx`) n'a aucun bouton ; Undercover, Tout Pile et
  Faux-Culte ont un petit bouton fantôme « ← Hub » (`.btn-back-hub`) en haut
  à gauche, peu visible, à rendre plus évident.
- **État au 10/12** (compte rendu `docs/rapports/2026-12-10-etape-3-bis.md`) :
  livrables faits, `npm test` passe (102 tests unitaires, 25 e2e). Spyfall a
  « Fin de la partie » et « Quitter la partie » sur le mécanisme commun ;
  l'imposteur qui quitte avant la fin du vote annule la manche, sans points
  (règle tranchée par Claude, à confirmer). 25 lieux (dans
  `apps/backend/src/games/spyfall/data/`, pas dans `shared-spyfall/src/`),
  62 questions sourcées, bouton « ← Retour aux jeux » sur l'écran d'entrée des
  quatre jeux. Après relecture de Kévin : lieux et questions acceptés ;
  Tout Pile passe à des questions « exactes » ou « à 5 % près », marge
  affichée ; Spyfall à 54 lieux, tirés sans répétition dans une partie. Reste
  avant validation : une partie de Spyfall sur de vrais téléphones, la règle de
  l'imposteur qui quitte, et un coup d'œil aux activités des 29 derniers lieux.
- **Validation au 17/12** (même compte rendu) : partie sur vrais téléphones
  bonne ; règle de l'imposteur qui quitte confirmée par Kévin ; activités
  relues ; partie à 5 simulée par Playwright. Deux défauts d'affichage du vote
  et de la devinette de l'imposteur corrigés (`0ab0d18`) et couverts par les
  e2e. `npm test` passe (105 tests unitaires, 25 e2e).
- **Tests** : un e2e de partie complète par jeu ; pour Spyfall, l'hôte quitte
  et la partie continue, « Fin de la partie » mène au classement ; pour chaque
  jeu du hub, le bouton de retour de l'écran d'entrée ramène au choix des
  jeux, y compris en arrivant par un lien d'invitation. Manuel (Kévin) : relire
  les lieux et les questions ajoutés ; une partie de Spyfall sur de vrais
  téléphones, avec « Quitter » et « Fin de la partie ».
- **Fichiers** : le rapport de revue, `apps/*/src/games/spyfall/`,
  `shared-spyfall/src/`,
  `apps/frontend/src/games/tout-pile/data/README.md`,
  `apps/frontend/src/games/*/pages/HomePage.tsx`, `apps/frontend/src/index.css`
  (`.btn-back-hub`), `docs/NOUVEAU_JEU.md`

## Étape 4 — When I Dream dans le hub

- **Statut** : en cours (2026-12-17)
- **État au 17/12** (compte rendu `docs/rapports/2026-12-17-etape-4.md`,
  décision 0003) : jeu copié dans `apps/when-i-dream/`, servi par le backend
  sous `/when-i-dream/`, carte sur l'accueil, bouton « ← Retour aux jeux ».
  `npm test` passe (105 + 15 tests unitaires, 28 e2e). Reste avant
  validation : construire l'image Docker et déployer sur le NAS, puis une
  partie sur de vrais téléphones.
- **Échéance** : 17 décembre
- **Exigences** : E1, E8
- **Prérequis** : étape 2 validée
- **Livrable** : When I Dream accessible depuis l'accueil. Son serveur est
  séparé et sans NestJS : le garder tel quel derrière la même adresse, sans le
  réécrire, sauf si la revue montre un blocage.
- **Tests** : tests du serveur de When I Dream ; e2e accueil → partie → scores.
- **Fichiers** : `apps/` du dépôt When I Dream (`E:/source/when-I-dream` sur
  le PC, `/home/coder/projects/when-i-dream` sur la machine de dev),
  `apps/frontend/src/hub/HubPage.tsx`, `compose.yml`

## Étape 5 — Time's Up

- **Statut** : en cours (18/12) : jeu, 200 cartes et tests écrits ; reste la
  relecture des cartes par Kévin et une partie sur un vrai téléphone. Détail dans
  `apps/frontend/src/games/times-up/README.md`.
- **Échéance** : 18 décembre
- **Exigences** : E9
- **Prérequis** : étape 2 validée
- **Livrable** : jeu sur un seul téléphone qui passe de main en main ; équipes,
  trois manches, minuteur, scores ; 200 cartes.
- **Tests** : logique des manches et des scores ; e2e d'une partie courte.
  Manuel (Kévin) : relire les cartes.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/frontend/src/games/tout-pile/`
  (modèle de jeu sans serveur)

## Étape 6 — Rank King

- **Statut** : en cours (18/12) : jeu, 80 thèmes et tests écrits ; reste la
  relecture des thèmes par Kévin et une partie sur de vrais téléphones. Règles
  et choix de conception : `docs/RANK_KING_RULES.md`. `npm run build`,
  `npm run test:unit` (165 tests) et `npx playwright test` (52 tests) passent.
- **Échéance** : 20 décembre
- **Exigences** : E10
- **Prérequis** : étape 2 validée
- **Livrable** : le Roi reçoit un thème secret et classe les joueurs, les
  autres votent pour le thème, scores ; 80 thèmes.
- **Tests** : tirage, vote et score ; e2e à 4 joueurs. Manuel (Kévin) : relire
  les thèmes.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/*/src/games/undercover/` (modèle
  de jeu avec vote)

## Étape 7 — Qui suis-je ?

- **Statut** : en cours (21/12) : jeu et tests écrits ; son du chrono ajouté
  (tic chaque seconde, ding de fin) ; `npm test` vert 3 fois de suite (65 e2e).
  Les anciens « Page crashed » venaient des e2e, qui laissaient un contexte de
  navigateur ouvert par joueur jusqu'à la fin du worker : corrigé. Reste
  l'essai sur un vrai téléphone (lisibilité à 2 mètres, son, dont iPhone en mode
  silencieux). Commencée avant la validation de l'étape 5, au choix de Kévin. Détail dans
  `docs/rapports/2026-12-21-etape-7.md`.
- **Échéance** : 21 décembre
- **Exigences** : E11
- **Prérequis** : étape 5 validée
- **Livrable** : un téléphone sur le front, en paysage, minuteur, trouvé ou
  passé, score ; réutilise les cartes et le minuteur de Time's Up ; tic du
  chrono à chaque seconde (plus aigu dans les 10 dernières) et ding de fin.
- **Tests** : logique du score ; e2e en paysage ; e2e du son avec un faux
  AudioContext. Manuel (Kévin) : lisible à 2 mètres ; son sur un vrai téléphone,
  dont iPhone en mode silencieux.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/frontend/src/games/times-up/`

## Étape 8 — Blind Test

- **Statut** : en cours (22/12) : jeu, règles (`docs/BLIND_TEST_RULES.md`) et
  tests écrits. Reste l'essai sur de vrais téléphones (réactivité du buzzer au
  doigt, vibration, un animateur qui passe sur son lecteur de musique) et la
  préparation de la playlist par Kévin. Détail dans
  `docs/rapports/2026-12-22-etape-8.md`.
- **Échéance** : 23 décembre
- **Exigences** : E12
- **Prérequis** : étape 3 bis validée
- **Livrable** : buzzer sur chaque téléphone, l'animateur valide ou refuse,
  scores ; buzzer propre au jeu, un seul gagnant garanti par le serveur.
  Aucune musique dans l'appli.
- **Tests** : deux buzz presque simultanés donnent un seul gagnant ; e2e à
  3 joueurs et un animateur. Manuel (Kévin) : préparer la playlist.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/*/src/games/blind-test/`,
  `shared-blind-test/`

## Étape 9 — Une famille en or

- **Statut** : en cours (22/12) : jeu, 20 questions et tests écrits. Reste la
  relecture des 20 questions par Kévin et un essai réel. Détail dans
  `docs/rapports/2026-12-22-etape-9.md`.
- **Échéance** : 26 décembre
- **Exigences** : E13
- **Prérequis** : étape 2 validée
- **Livrable** : tableau des réponses piloté par l'animateur, trois fautes, vol
  des points ; 20 questions aux scores inventés, sans vrai sondage.
- **Tests** : fautes, vol et total ; e2e d'une manche. Manuel (Kévin) : relire
  les questions.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/frontend/src/games/tout-pile/`

## Étape 10 — Répétition générale et gel

- **Statut** : en cours (22/12) : partie automatisée faite (contraste, audit
  axe en 375 px, règles de l'accueil, Faux-Culte masqué, secours PC documenté
  et essayé sur la machine de dev). Reste, à la main : tout
  `docs/PLAN_TESTS_MANUELS.md` (dont l'essai du secours sur le PC et le
  déploiement sur le NAS), la correction des défauts de la répétition, puis le
  gel. Détail dans `docs/rapports/2026-12-22-etape-10.md`.
- **Échéance** : 28 décembre
- **Exigences** : E1 à E13 et E17, pour les jeux livrés (sans E6)
- **Prérequis** : étapes 3, 3 bis et 4 validées ; les jeux non finis au 27 décembre
  sont masqués de l'accueil, Faux-Culte aussi
- **Livrable** : défauts de la répétition corrigés, règle en une phrase pour
  chaque jeu, lancement de secours sur le PC si le NAS tombe, essayé. Contraste
  du texte blanc sur les boutons rouges (`.btn-primary`, #e63946, environ 4,2:1
  au lieu des 4,5:1 du niveau AA) corrigé dans les jeux autres que Qui suis-je.
  Ensuite, corrections bloquantes seulement.
- **Tests** : `npm test`, avec un audit d'accessibilité des écrans principaux
  en 375 px (R8). Manuel (Kévin) : une partie de chaque jeu avec de
  vrais téléphones, à l'emplacement et sur le réseau prévus si possible.
- **Fichiers** : `apps/frontend/src/hub/HubPage.tsx`, `docs/rapports/`

## Étape 11 — Undercover, modes « rôle caché » et « élimination secrète »

- **Statut** : à faire
- **Échéance** : après le 31 décembre
- **Exigences** : E14, E15
- **Prérequis** : étape 10 validée
- **Livrable** : deux cases indépendantes dans la configuration de l'hôte,
  décochées par défaut. Règles mises à jour.
  - « Rôle caché » : le serveur n'envoie plus leur camp aux Civils ni aux
    Undercover avant leur élimination ou la fin de la manche, et la carte a le
    même aspect pour les deux.
  - « Élimination secrète » : la bannière annonce l'éliminé sans son rôle, que
    le serveur n'envoie à personne avant la fin de la manche. Mr. White éliminé
    se dévoile pour deviner.
  - Les deux cochées : un éliminé n'apprend son camp qu'à la fin de la manche.
- **Tests** : en mode caché, les données reçues par un Civil et par un
  Undercover ne diffèrent que par le mot, y compris après un rechargement ; en
  mode normal, rien ne change ; en élimination secrète, aucun message ne
  contient le rôle de l'éliminé avant la fin, y compris après un rechargement ;
  e2e d'une manche dans chaque mode et avec les deux.
- **Fichiers** : `shared-undercover/src/`, `apps/backend/src/games/undercover/`,
  `apps/frontend/src/games/undercover/components/` (`ConfigForm.tsx`,
  `RoleCard.tsx`, `VoteResolvedBanner.tsx`), `docs/UNDERCOVER_RULES.md`

## Étape 12 — Jouer à distance par Tailscale

- **Statut** : en cours (portail publié, G1 validé le 2026-12-23 ; invitation
  qui ouvre l'accès à redéployer ; restent les tests G2 à G9)
- **Échéance** : à fixer par Kévin, après le 31 décembre de préférence : le
  portail change du code (gel de l'étape 10). Ne dépend pas de l'étape 11.
- **Exigences** : E20
- **Prérequis** : appli déployée sur le NAS (port 3080)
- **Décidé le 2026-12-23** : Tailscale Funnel (un simple lien, rien à installer)
  avec un portail ouvert par un lien secret que Kévin envoie à qui il veut. Pas
  de mot de passe à taper. Un accès sans aucune barrière est écarté : l'adresse
  est publique et se trouve facilement.
- **Port** : 10000, réservé à ce projet, à la racine. Funnel n'accepte que 443,
  8443 et 10000, et les deux premiers sont pris. Réunions de papa est abandonné
  (confirmé par Kévin le 2026-12-23), l'essai de Frigo aussi. Au début de
  l'étape, relever avec `funnel status` ce qui y reste publié, et le retirer.
- **Ports relevés le 2026-12-23** (fichiers `compose` et documents des projets,
  `ss -ltnp` lancé par Kévin sur le NAS). Les ports Tailscale viennent des
  documents seulement : le conteneur était arrêté, sa configuration n'a pas pu
  être lue.

  | Port | Usage |
  |---|---|
  | 443 (Tailscale) | Jellyfin |
  | 8443 (Tailscale) | taches-menageres (Aimant), en production |
  | 10000 (Tailscale) | ce hub à l'étape 12 ; anciens usages abandonnés (Frigo, Réunions de papa) |
  | 3000 (NAS) | taches-menageres, en `127.0.0.1` |
  | 3080 (NAS) | ce hub |
  | 4321, 8096 (NAS) | tableau de bord ; Jellyfin |
  | 80, 443, 5443, 9443, 9999 (NAS) | nginx du NAS |
  | 6500, 8384, 8444, 22000 (NAS) | autres conteneurs Docker |

- **Blocage constaté le 2026-12-23** : le conteneur `tailscale_tailscale-1` est
  arrêté. Trouver pourquoi et le relancer avant tout le reste ; vérifier qu'il
  redémarre avec le NAS (`restart: unless-stopped`).
- **À faire en premier** (Kévin, en SSH sur le NAS) : relever l'existant et le
  garder pour comparer après.
  `sudo docker exec tailscale_tailscale-1 tailscale serve status`, la même
  commande avec `funnel status`, et `sudo ss -ltnp`.
- **Livrable** : l'appli en `https` par Funnel, derrière le portail ; commandes
  de publication et de retrait dans `README.md` (retirer ce port seulement,
  jamais `reset`, qui efface aussi les autres applis) ; Q4, Q6, Q12 et les
  exceptions R11 révisées dans `BESOIN.md` ; décision dans `docs/decisions/`.
- **Portail** :
  - Proposition : un second port d'écoute, publié sur `127.0.0.1` seulement et
    visé par Funnel, exige la clé. Le port 3080 reste sans clé sur le Wi-Fi. La séparation se fait par le port, jamais d'après un en-tête
    de la requête, qui peut être falsifié.
  - Tout est bloqué sans la clé, sauf la page du portail et `/health` :
    pages, API, sockets du hub et de When I Dream (son serveur est séparé).
  - Clé aléatoire d'au moins 128 bits, gardée dans `.env` ; ajouter `.env` à
    `.gitignore` et à `.dockerignore`, avec un `.env.example` sans valeur.
    L'appli refuse d'ouvrir le port public si elle manque.
  - Le lien porte la clé après un `#` : elle n'est pas envoyée dans l'adresse et
    ne finit pas dans les journaux. La page du portail l'échange contre un
    cookie, puis la retire de la barre d'adresse.
  - Session par cookie signé (`HttpOnly`, `Secure`, `SameSite=Lax`, durée
    limitée), au nom propre à ce jeu : les cookies sont communs aux ports du
    même nom d'hôte, donc à Aimant. Changer la clé déconnecte tous les
    appareils, sockets ouvertes comprises.
  - Essais limités par adresse et au total, sans pouvoir bloquer les joueurs
    déjà entrés.
  - Un lien d'invitation garde son code de partie après le portail. À trancher :
    l'invitation à distance contient-elle la clé (un seul lien à envoyer) ?
- **À prévoir aussi** :
  - Le lien et le QR code d'invitation reprennent l'adresse de celui qui invite :
    un hôte sur le Wi-Fi donne une adresse locale, inutilisable à distance.
    Proposer aussi l'adresse publique.
  - Les jeux sur un seul téléphone et ceux joués à l'oral demandent un appel
    vocal ou vidéo à côté. Dire lesquels se jouent bien à distance.
  - `CORS_ORIGINS` : sans doute rien à changer. Le 23/12, l'appli déployée a
    accepté des connexions portant une origine Tailscale.
- **Revue de sécurité avant publication** (R11) : portail, limite des créations
  de partie, retrait de la route de Faux-Culte, voisinage avec Aimant sur le même
  nom d'hôte. Funnel coupé hors des soirées.
- **Tests** : sur le port public et sans la clé, chaque page, API et socket
  (hub et When I Dream) est refusée ; mauvaise clé, essais limités,
  cookie falsifié ou expiré ; invitation suivie à travers le portail ; port 3080
  inchangé. Manuel (Kévin) : une partie de Spyfall et une de When I Dream avec un
  joueur en 4G et deux sur le Wi-Fi ; téléphone verrouillé 2 minutes en 4G ;
  Jellyfin et Aimant répondent toujours ; l'accès survit à un redémarrage du NAS.
- **Fichiers** : `README.md`, `BESOIN.md`, `docs/decisions/`, `compose.yml`,
  `.gitignore`, `.dockerignore`, `.env.example`, `apps/backend/src/main.ts`,
  `apps/backend/src/common/`, `apps/frontend/src/hub/InvitePanel.tsx`,
  `apps/when-i-dream/web/src/components/InvitePanel.tsx`

## Étape 13 — Spyfall : règle de la devinette, chrono facultatif, aides et interface

- **Statut** : à faire, dans une session à part. Demandée par Kévin le
  2026-12-23, après une partie à 5 appareils.
- **Échéance** : 28 décembre (gel de l'étape 10). Ne dépend pas de l'étape 11.
  Les lots sont dans l'ordre de priorité : s'arrêter après n'importe lequel
  laisse un jeu complet.
- **Exigences** : E5, E21
- **Prérequis** : étape 12 commitée. Le dossier de travail est aussi celui du
  déploiement : pas de build sur le NAS pendant le développement.
- **Ajout du 2026-12-23** (E31) : réglage « Jusqu'à trouver l'imposteur » (par
  défaut) ou « Une seule accusation ». La règle du lot 1 (innocent désigné,
  égalité ou aucun vote : résultats directs) ne vaut plus que pour la seconde.

### Lot 1 — Corrections

- **Devinette de l'imposteur** : seulement s'il est désigné par le vote.
  Aujourd'hui `resolveVotes` (`spyfall-game.service.ts`) passe toujours en
  `BONUS_GUESS` : l'imposteur non démasqué cherche dans la liste, et se trahit
  devant les autres. À faire : imposteur désigné, phase `BONUS_GUESS` ; innocent
  désigné, égalité ou aucun vote, directement `ROUND_RESULTS` avec
  la révélation complète (`round-ended`).
  - Les points ne changent pas : imposteur désigné, +1 par innocent, puis +1 à
    l'imposteur s'il trouve le lieu ; sinon +1 à l'imposteur.
  - Le serveur refuse une devinette hors de ce cas. `RoundReveal` ne doit plus
    dire « Aucune tentative (imposteur absent) » quand il n'y avait pas droit.
  - Vérifier les départs et coupures pendant le vote et la devinette.
- **Fenêtre de confirmation centrée** en hauteur et en largeur, sur PC et
  téléphone. Cause : le `margin: 0` global de `index.css` annule le centrage
  natif de `<dialog>` ; `.confirm-dialog` doit reprendre `margin: auto`. La
  fenêtre est commune à tous les jeux en réseau.
- **QR codes** : rien à développer, les cinq jeux en réseau visibles utilisent
  déjà l'invitation avec clé et code (étape 12). Étendre le test « téléphone
  neuf », fait pour un jeu du hub et When I Dream, à Spyfall, Undercover, Rank
  King et Blind Test.

### Lot 2 — Chrono facultatif

- Réglage de l'hôte dans la salle d'attente, visible de tous : **sans chrono par
  défaut**, ou 3, 5, 8 ou 10 minutes. Même modèle que le `ConfigForm`
  d'Undercover, valeur contrôlée par le serveur. Il vaut pour toutes les manches.
- Bouton « Passer au vote » pour l'hôte, **avec ou sans chrono** : sans lui, une
  manche sans chrono ne finirait jamais. Confirmation avant de couper la
  discussion. Un hôte qui part ou se coupe passe la main, comme ailleurs.
- Avec chrono, le vote s'ouvre à la fin du temps, comme aujourd'hui. Un clic au
  même instant ne doit ouvrir qu'un vote, et le minuteur du serveur est annulé.
- Adapter `SPYFALL_DISCUSSION_MS`, dont dépendent les tests, et les textes qui
  parlent du chrono.

### Lot 3 — Aides pendant la discussion et le vote

- **Soupçons** : toucher un joueur de la liste pose ou retire un repère « suspect »
  (icône et texte, pas la couleur seule). Pas sur soi-même. Repère rappelé sur
  l'écran de vote, sans voter à la place du joueur.
- **Liste des lieux** : bouton « Afficher la liste des lieux », pour **tous** les
  joueurs, repliée au départ. Toucher un lieu le barre, retoucher le rétablit.
  Lieux barrés repris dans la devinette de l'imposteur, toujours sélectionnables.
  - Même aspect pour l'imposteur et les innocents : le vrai lieu n'est pas mis en
    avant chez les innocents, sinon un écran aperçu donne la réponse.
  - 54 lieux : grille compacte, lisible à 320 px, cibles d'au moins 44 px.
- Repères et lieux barrés restent **sur l'appareil**, jamais envoyés au serveur.
  Gardés après un rechargement, remis à zéro à chaque manche.

### Lot 4 — Interface

- Lieu et activité au centre, en grand et en couleur, avec une hiérarchie nette :
  le lieu d'abord, l'activité ensuite. Tenir les noms longs à 320 px.
- Imposteur : plus de liste à puces. Un titre fort, une phrase d'objectif et, au
  plus, trois conseils courts mis en forme.
- **Décidé par Kévin le 2026-12-23** : même mise en page et même couleur de fond
  pour les deux rôles, sinon l'écran de l'imposteur se repère de loin dans la
  même pièce. Un bouton « Masquer mon rôle » cache la carte.
- Captures montrées à Kévin avant de finir ce lot.
- Contraste AA, y compris les textes gris actuels ; `e2e/accessibilite.spec.ts`
  couvre les nouveaux écrans.

### Tests et fichiers

- **Tests** : unitaires sur le vote (désigné, innocent désigné, égalité, aucun
  vote), la devinette refusée et le réglage du chrono ; e2e d'une manche sans
  chrono, d'une manche avec, d'un imposteur non démasqué (aucun écran de
  devinette chez personne), des repères gardés après rechargement et absents des
  messages réseau ; fenêtre centrée en 375 et 1280 px. `npm test` et
  `npm run test:soiree` (adapter la partie de Spyfall). Manuel (Kévin) : une
  partie dans la même pièce ; peut-on deviner l'imposteur en regardant les gens
  utiliser leur téléphone ?
- **Fichiers** : `apps/backend/src/games/spyfall/`, `shared-spyfall/src/`,
  `apps/frontend/src/games/spyfall/`, `apps/frontend/src/hub/ConfirmDialog.tsx`,
  `apps/frontend/src/index.css`, `e2e/spyfall.spec.ts`,
  `e2e/acces-distant.spec.ts`, `e2e-soiree/soiree.spec.ts`,
  `docs/PLAN_TESTS_MANUELS.md`

## Étape 14 — Garder son pseudo d'un jeu à l'autre

- **Statut** : à faire, pas urgent (demandé par Kévin le 2026-12-23)
- **Échéance** : après le 31 décembre
- **Exigences** : E22
- **Prérequis** : étape 13 terminée
- **Constat** : Spyfall, Undercover, Rank King et Blind Test partagent déjà le
  pseudo et l'avatar (`AuthContext.tsx`, `localStorage`). When I Dream a son
  propre front et ne les lit pas : on y ressaisit son pseudo.
- **Livrable** : When I Dream préremplit le pseudo du hub et y enregistre celui
  qu'on y saisit, sans toucher à l'identité de joueur du hub (`playerId`,
  `sessionId`). Le pseudo reste modifiable. Les limites de longueur des deux
  côtés sont compatibles. Jeux sur un seul téléphone : non concernés.
- **Limite** : la mémoire est propre au navigateur et à l'adresse. Passer du
  Wi-Fi au lien public, ou en navigation privée, demande de le ressaisir.
- **Tests** : e2e d'un pseudo saisi dans Spyfall et retrouvé dans When I Dream,
  puis l'inverse ; stockage vide ou indisponible.
- **Fichiers** : `apps/frontend/src/hub/AuthContext.tsx`,
  `apps/when-i-dream/web/src/`, `e2e/when-i-dream.spec.ts`

## Étape 15 — Tout Pile : interface et signalements

- **Statut** : à faire (demandé par Kévin le 2026-12-23, après une partie)
- **Échéance** : interface avant le gel du 28 décembre si le temps le permet,
  sinon après le 31
- **Exigences** : E7, E23
- **Prérequis** : étape 13 terminée
- **Livrable** :
  - Interface plus vivante : question en grand, couleurs des équipes, révélation
    mise en scène. Contraste AA, tenue à 320 px. Captures montrées à Kévin.
  - Questions : l'ordre est déjà tiré au hasard à chaque partie. Retenir sur
    l'appareil les questions déjà vues, pour qu'une nouvelle partie commence par
    les autres.
  - Signalements réunis au même endroit. Aujourd'hui ils restent sur l'appareil
    qui a signalé (`/tout-pile/flags`, `localStorage`). Décidé par Kévin
    le 2026-12-23 : les envoyer au NAS, dans un volume à part, car chaque
    déploiement efface la base. Pas urgent.
- **Déjà corrigé le 2026-12-23** : question q8 (Tokyo, « en millions »), réponse
  37 au lieu de 37000000. Aucune autre question ne mélange ces unités.
- **Tests** : deux parties de suite sans question commune tant qu'il en reste ;
  stockage indisponible ; e2e existants.
- **Fichiers** : `apps/frontend/src/games/tout-pile/`, `e2e/tout-pile.spec.ts`

## Étape 16 — Une famille en or : tableau sur un second écran

- **Statut** : à faire, pas urgent (demandé par Kévin le 2026-12-23)
- **Échéance** : après le 31 décembre
- **Exigences** : E13, E24
- **Prérequis** : étape 10 validée
- **Livrable** : l'animateur garde sa vue sur son téléphone pendant qu'un autre
  appareil (télé, PC, tablette) affiche le tableau en direct, rejoint par code ou
  QR code. Le jeu est aujourd'hui sans serveur : l'état passe par le serveur, sur
  le mécanisme de connexion commun (`docs/NOUVEAU_JEU.md`). Le mode à un seul
  appareil reste possible.
- **Points d'attention** : l'écran du tableau ne reçoit jamais les réponses
  masquées, même dans les données ; il se remet à jour après une coupure ; un
  rechargement chez l'animateur ne perd plus la partie.
- **Tests** : unitaire sur les données envoyées au tableau ; e2e animateur et
  tableau sur deux appareils, coupure et rechargement compris. Manuel (Kévin) :
  sur la télé.
- **Fichiers** : `apps/frontend/src/games/famille-en-or/`,
  `apps/backend/src/games/`, `docs/decisions/`

## Étape 17 — Qui suis-je ? : pencher le téléphone pour répondre

- **Statut** : à faire, pas urgent (demandé par Kévin le 2026-12-23)
- **Échéance** : après le 31 décembre
- **Exigences** : E11, E25
- **Prérequis** : étape 12 terminée
- **En attendant** (2026-12-23) : le téléphone est posé devant le joueur, écran
  vers les autres, qui touchent les boutons « Trouvé » et « Passé ». Consignes
  modifiées ; le jeu lui-même ne change pas.
- **Livrable** : téléphone sur le front, écran penché vers le haut pour « trouvé »,
  vers le bas pour « passé », avec un son différent pour chacun. Il faut revenir à
  la position droite avant de répondre de nouveau. Boutons gardés en secours.
- **Points d'attention** : les capteurs exigent `https`, donc le lien public
  seulement ; l'iPhone demande une autorisation, au clic sur « Je suis prêt » ;
  sens de rotation du téléphone, réglage automatique au début du tour, anti-rebond.
- **Tests** : logique pure à partir de mesures simulées ; e2e avec un faux capteur.
  Manuel (Kévin), indispensable : iPhone et Android, dans les deux sens.
- **Fichiers** : `apps/frontend/src/games/qui-suis-je/`

## Étape 18 — When I Dream : un seul arbitre, mots cachés au Rêveur

- **Statut** : en cours (23/12) : code et tests écrits ; reste la partie manuelle
  de Kévin (C9 à C12). Demandé après une partie à 5
- **Échéance** : 28 décembre (gel de l'étape 10)
- **Exigences** : E26
- **Prérequis** : étape 13 terminée et commitée
- **Un arbitre par nuit** (corrigé par Kévin le 2026-12-23 ; la première version
  changeait d'arbitre à chaque mot) : le joueur qui suit le Rêveur dans l'ordre
  des joueurs a les boutons « Passer le mot », « Le Rêveur a trouvé ! » et
  « Mauvaise réponse » pendant toute la nuit, puis coche le récit. Les autres
  voient son nom. Il change seulement quand le Rêveur change.
  - Seul l'arbitre agit, et chaque appui porte le numéro du mot : un appui en
    double ou en retard est ignoré. Les boutons restent inactifs 0,8 s après un
    nouveau mot, contre le second appui involontaire.
  - Arbitre déconnecté ou parti : le joueur connecté suivant prend le relais et
    le garde jusqu'à la fin de la manche, sauf s'il part à son tour.
  - « Passer le mot » tire un autre mot (décidé par Kévin le 2026-12-23), alors
    qu'aujourd'hui il passe seulement le tour d'indice. Le mot passé va côté
    Croquemitaine, comme dans les règles du jeu (le Rêveur dit « Je passe », carte
    côté bleu, 1 point par carte ; source ultraboardgames.com, lue le 2026-12-23).
    Il n'entre pas dans le récit.
  - Les indices tournent à l'oral autour de la table : l'appli n'indique que
    l'arbitre. Mettre `RULES.md` à jour, historique compris.
- **Mots cachés au Rêveur** : pendant son récit, il ne voit pas la liste, seulement
  la consigne de raconter son rêve. Les autres la voient. Elle lui est montrée
  avec les scores.
  - Le masquage se fait sur le serveur : `fairyWords` et les mots de
    `resolvedCards` sont aujourd'hui envoyés à tous dans l'état du salon. Le
    Rêveur ne doit les recevoir ni la nuit ni pendant le récit, y compris après
    un rechargement.
- **Historique des mots jugés** (demandé par Kévin le 2026-12-23, pour vérifier
  l'arbitre) : tous les esprits voient chaque mot jugé et la décision (« Trouvé »,
  « Mauvaise réponse », « Passé »), la dernière en avant, sous les boutons. Encore
  visible pendant le récit, et par tous avec les scores. Envoyé joueur par joueur
  par le serveur, jamais au Rêveur avant les scores ; remis à zéro à chaque
  manche. Pas d'annulation. Code et tests écrits ; reste C9.
- **Fin du sablier** (validé par Kévin le 2026-12-23) : le mot affiché et non
  jugé ne compte pour personne (ni côté, ni point, ni récit, ni historique) ; un
  appui reçu après la fin est ignoré. Code et tests écrits ; reste C9.
- **Décompte du récit** : l'arbitre de la nuit coche les mots cités, puis
  valide. Les autres voient les coches en direct, sauf le Rêveur. Le Rêveur ne
  saisit plus de nombre. Bonus inchangé : +2 si tous les mots sont cochés. Aucun
  mot trouvé : simple bouton pour continuer.
- **Quitter** : porte et confirmation sur tous les écrans du jeu (voir étape 20).
  Vérifier le départ du Rêveur, de l'arbitre et de l'hôte en pleine manche, et le
  passage sous 4 joueurs.
- **Tests** : unitaires (arbitre par manche, relais, refus, appuis simultanés, coupures, données
  reçues par le Rêveur) ; e2e d'une manche avec coches ; `npm run test:soiree`
  adapté. Manuel (Kévin) : une partie à 4 ou plus.
- **Fichiers** : `apps/when-i-dream/` (`shared/src/index.ts`, `server/src/game.ts`,
  `server/src/server.ts`, `web/src/components/NightScreen.tsx`, `DayScreen.tsx`,
  `RULES.md`), `e2e/when-i-dream.spec.ts`, `e2e/robustesse.spec.ts`

- **2026-12-24** (Kévin) : premier Rêveur tiré au hasard à chaque partie, puis
  ordre des joueurs en boucle ; phrase de l'arbitre retirée de l'écran de nuit.

## Étape 19 — Time's Up : sons et nombre de cartes

- **Statut** : en cours (23/12) : code et tests écrits ; reste la partie manuelle
  de Kévin (A10 à A13). Demandé après une partie
- **Échéance** : 28 décembre
- **Exigences** : E9, E27
- **Prérequis** : étape 13 terminée
- **Sons** : ceux de Qui suis-je ? (tic chaque seconde, plus aigu dans les
  10 dernières, ding de fin, vibration), à la place du bip jugé trop agressif.
  Réutiliser `qui-suis-je/lib/chrono.ts`, déplacé dans un dossier commun ;
  `unlockAudio` au clic qui lance le tour.
- **Cartes** : plus de choix du nombre de cartes.
  - Manche 1, sans limite de cartes. Quand chaque équipe a joué un tour, les
    joueurs choisissent : « Refaire un tour » ou « Passer à la manche 2 » (décidé
    par Kévin le 2026-12-23). Le nombre de cartes trouvées est affiché pour les
    aider. Les cartes trouvées forment le paquet des manches 2 et 3.
  - Manches 2 et 3 : ces seules cartes, jusqu'à la dernière, avec le nombre de
    cartes restantes affiché.
  - Cas limites : aucune carte trouvée en manche 1 (le dire et la rejouer),
    paquet de 200 cartes épuisé.
  - Écart assumé avec le jeu de société, où le paquet est fixé au départ.
- **Tests** : logique pure des manches ; e2e d'une partie courte ; sons avec un faux
  `AudioContext`.
- **Fichiers** : `apps/frontend/src/games/times-up/`,
  `apps/frontend/src/games/qui-suis-je/lib/chrono.ts`, `e2e/times-up*.spec.ts`

## Étape 20 — Le même bouton « Quitter » dans tous les jeux

- **Statut** : en cours (23/12) : code et tests écrits ; reste la partie manuelle
  de Kévin (D10, A24 à A26, B18). Demandé par Kévin
- **Échéance** : 28 décembre
- **Exigences** : E17, E28
- **Prérequis** : étape 13 terminée ; When I Dream est traité à l'étape 18
- **Constat** : Spyfall, Undercover, Rank King et Blind Test ont un bouton
  « Quitter la partie » avec confirmation, en bas de page. Une famille en or a
  seulement « Fin de la partie ». Tout Pile, Time's Up et Qui suis-je ? n'ont rien
  en cours de partie. When I Dream n'en a pas pendant les manches.
- **Livrable** : une petite porte au même endroit partout (en haut de l'écran), d'au
  moins 44 px, nommée « Quitter la partie » pour les lecteurs d'écran, puis
  « Êtes-vous sûr de vouloir quitter ? », Oui ou Non.
  - Jeux en réseau : même effet qu'aujourd'hui, l'ancien bouton est remplacé.
    « Fin de la partie » reste à l'hôte.
  - Jeux sur un seul appareil : prévenir que la partie sera perdue. Le chrono
    continue pendant la question. Pas de porte sur l'écran que touchent les
    joueurs dans Qui suis-je ? si elle risque d'être pressée par erreur.
- **Tests** : e2e par jeu, Oui et Non ; accessibilité.
- **Fichiers** : `apps/frontend/src/hub/GameExitControls.tsx`,
  `apps/frontend/src/games/*/pages/GamePage.tsx`, `docs/NOUVEAU_JEU.md`

## Étape 21 — Undercover : fin de manche et réponse de Mr. White

- **Statut** : à faire (demandé par Kévin le 2026-12-23, après une partie)
- **Échéance** : 28 décembre
- **Exigences** : E4, E29
- **Prérequis** : étape 13 terminée. Avant l'étape 11, qui touche aux mêmes écrans.
- **Fin de manche** : après une élimination, la manche continue avec les mêmes mots
  et les mêmes rôles, sauf si elle est gagnée.
  - Constat : elle continue déjà, sauf quand les infiltrés restants sont aussi
    nombreux que les civils (`checkWinner`). À 5 avec un Undercover et Mr. White,
    éliminer un seul civil suffit donc à tout arrêter.
  - Proposition : les infiltrés gagnent quand il ne reste qu'**un civil**. Les
    civils gagnent quand Undercover et Mr. White sont tous éliminés. Mr. White
    gagne aussi en trouvant le mot. S'il se trompe, la manche continue tant qu'il
    reste un Undercover et au moins deux civils.
  - À 3 joueurs avec un Undercover : éliminer un civil termine toujours la manche.
  - Départs en cours de manche : même calcul. Votes à égalité répétés : un nouveau
    tour à chaque fois, l'hôte peut toujours arrêter.
- **Réponse de Mr. White** : « Mr. White a proposé « MOT » : bonne réponse ! » ou
  « … : mauvaise réponse. », vu par tous.
  - Constat : ce message existe, mais il est affiché dans la phase de devinette, que
    le serveur quitte aussitôt. Personne ne le voit.
  - Le garder à l'écran au tour suivant et dans les résultats de la manche, y
    compris après un rechargement.
  - Si la manche continue, ne pas révéler le mot des civils.
- **Premier joueur** : inchangé, décidé par Kévin le 2026-12-23. L'ordre tiré reste
  affiché, Mr. White n'est jamais premier, un Undercover peut l'être.
- **Tests** : unitaires sur la victoire à 3, 5 et 8 joueurs, avec et sans Mr. White,
  départs compris ; e2e à 5 d'une manche à
  deux éliminations avec mauvaise réponse de Mr. White, mêmes mots et rôles au
  second tour, message vu par tous. `npm run test:soiree`.
- **Fichiers** : `apps/backend/src/games/undercover/game/`,
  `apps/frontend/src/games/undercover/components/` (`DescriptionPanel.tsx`,
  `MrWhiteGuessPanel.tsx`, `RoundReveal.tsx`), `shared-undercover/src/`,
  `docs/UNDERCOVER_RULES.md`, `e2e/undercover.spec.ts`

- **2026-12-24** (Kévin) : rôle et mot dans une grande carte, la même pour les
  trois rôles (sans les pastilles de couleur).

## Étape 22 — Une famille en or : alternance en option

- **Statut** : en cours (23/12) : code et tests écrits ; reste la partie manuelle
  de Kévin (A14 à A16)
- **Échéance** : 28 décembre si le temps le permet, sinon après le 31
- **Exigences** : E13, E30
- **Prérequis** : étape 13 terminée
- **Livrable** : au réglage de la partie, « Règle de l'émission » (par défaut,
  inchangée) ou « Chacun son tour ».
- **« Chacun son tour »**, confirmé par Kévin le 2026-12-23 :
  - après chaque réponse, bonne ou fausse, la main passe à l'autre équipe ;
  - les points d'une bonne réponse vont à l'équipe qui l'a donnée ;
  - trois fautes pour une équipe : elle ne joue plus de la manche, l'autre
    continue seule ; pas de vol ;
  - la manche finit quand tout est trouvé ou que les deux équipes sont sorties.
- L'équipe qui a la main et les fautes de chacune se lisent sur les deux vues.
  « Annuler » marche dans les deux règles.
- **Tests** : logique pure des deux règles ; e2e d'une manche en alternance.
- **Fichiers** : `apps/frontend/src/games/famille-en-or/`,
  `e2e/famille-en-or*.spec.ts`

## Étape 23 — Devine tête

- **Statut** : en cours (24/12) : code et tests écrits ; reste la partie manuelle
  de Kévin (A27 et A28, C17 à C19). Compte rendu :
  `docs/rapports/2026-12-24-etape-23.md`
- **Échéance** : 27 décembre (plus aucun nouveau jeu après)
- **Exigences** : E1, E2, E3, E17, E28, E32
- **Prérequis** : étape 20 terminée
- **Livrable** : carte « Devine tête » à l'accueil ; salle d'attente avec code et QR
  code ; réglages de l'hôte (catégories, « On rejoue après un oui ») visibles de
  tous ; manche (décompte de 5 s pour poser le téléphone, nom en grand, « J'ai
  trouvé » avec confirmation) ; classement de la manche et cumul ; porte, « i »,
  « Fin de la partie ».
  - Le serveur fait autorité et garde la manche en base : rechargement et
    verrouillage rendent le même nom. Chaque téléphone ne reçoit que le sien avant
    le classement.
  - Au moins 2 joueurs pour lancer. Un joueur arrivé en cours de manche joue à la
    suivante. Un joueur coupé (non parti) bloque la manche : l'hôte la termine.
  - Un nom ne revient pas dans la partie avant que les catégories cochées soient
    épuisées.
  - Veille de l'écran : `navigator.wakeLock` n'existe qu'en `https` (ou
    `localhost`) ; sur le Wi-Fi en `http`, les joueurs sont prévenus (voir E18).
- **Tests** : logique de la manche (distribution, ordre d'arrivée, points, départs,
  fin par l'hôte) ; e2e d'une partie à 3 (réglages, rechargement, deux manches,
  départ) ; porte, règles, retour à l'accueil, code d'un autre jeu, accessibilité.
  Manuel (Kévin) : une partie avec de vrais téléphones.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/backend/src/games/devine-tete/`,
  `apps/frontend/src/games/devine-tete/`, `e2e/devine-tete.spec.ts`

## Plus tard — Devine tête à distance

Non planifié, hors de l'étape 23 (noté le 2026-12-24) : un mode à distance où
chacun voit sur son écran les noms des autres, mais pas le sien.

## Note du 2026-12-24 — règles dans chaque jeu

Demandé par Kévin : un bouton « i » à côté du titre, à l'accueil des neuf jeux
visibles et dans les salles d'attente, ouvre une fenêtre avec les règles. Textes
dans `apps/frontend/src/hub/gameRules.ts` et, pour When I Dream, dans son
`components/GameRules.tsx` ; à relire quand une règle change. Faux-Culte non
touché. Tests : `e2e/regles.spec.ts` ; manuel : E5.

## Note du 2026-12-24 — chronos et sons

- Bug vu en vrai (Rank King, 270 s au lieu de 45) : les chronos se calculaient
  avec l'heure du téléphone. Le serveur envoie désormais le temps restant et le
  client compte à partir de la réception (`apps/frontend/src/lib/deadline.ts`,
  partagé avec When I Dream). Rank King, Spyfall, When I Dream.
- Demandé par Kévin : chrono du vote de Rank King réglable par l'hôte (sans
  chrono par défaut, sinon 30 à 120 s), « Clore le vote » sans chrono. Colonne
  `voteSeconds`, facultative : la base existante est gardée.
- Demandé par Kévin : sons du chrono de Qui suis-je ? sur le téléphone de
  l'hôte (Rank King, Spyfall) et de l'arbitre (When I Dream).
- Tests : `e2e/chronos-decales.spec.ts`, `e2e/chronos-sons.spec.ts`,
  `e2e/chrono-logique.spec.ts` ; manuel : B16, C6, C7, C15, D17.


## Note du 2026-12-24 — durée de la nuit et journal des pannes

- Demandé par Kévin : durée de la nuit de When I Dream réglable par l'hôte en
  salle d'attente (1 min, 1 min 30, 2 min par défaut, 3 min).
- Avant d'ouvrir l'appli à des amis : journal sans donnée personnelle
  (`apps/backend/src/common/journal.ts`), erreurs des navigateurs comprises
  (`POST /journal/navigateur`), écran « Recharger » au lieu d'une page blanche,
  volume Docker `journal` séparé de la base. Non essayé sous Docker.
- Tests : `journal.spec.ts`, `client-report.spec.ts`, `server.test.ts`,
  `e2e/journal.spec.ts`, `e2e/when-i-dream.spec.ts` ; manuel : C16, E6.

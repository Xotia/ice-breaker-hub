---
slug: ice-breaker
commande_test: "npm test"   # à créer à la racine à l'étape 2
commande_deploiement: "à définir à l'étape 2"
valide: oui
maj: 2026-12-07
---

# Ice-Breaker — plan

> Statuts possibles : `à faire`, `en cours`, `validée`, `échouée`.
> Une session neuve par étape, qui lit `BESOIN.md`, l'étape et ses fichiers.
>
> **Scène d'usage (Q11) vraie dès l'étape 3**, avec quatre jeux.
> **Retard** : on retire d'abord Une famille en or, puis Blind Test, puis
> Qui suis-je. Aucun nouveau jeu après le 27 décembre. Un jeu retiré est reporté
> après la soirée : le projet n'est terminé qu'avec les 10 jeux opérationnels.

## Étape 1 — Revue des cinq jeux existants

- **Statut** : à faire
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
  Manuel (Kévin) : une partie d'Undercover avec de vrais téléphones.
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

- **Statut** : à faire
- **Échéance** : 12 décembre
- **Exigences** : E1, E2, E3
- **Prérequis** : étape 1 validée ; plan ajusté selon la revue, puis
  contrôle de cohérence R15 sans écart bloquant
- **Livrable** : le backend sert aussi le front, sur un seul port ; `/health` ;
  déploiement en une commande à l'emplacement cible ; reconnexion commune à
  tous les jeux (rejoindre à chaque `connect`) ; QR code pour rejoindre ;
  `npm test` à la racine.
- **Tests** : `/health` répond à l'emplacement cible ; e2e : un joueur coupé
  30 s retrouve sa partie sans recharger. Manuel (Kévin) : rejoindre par le
  Wi-Fi de la maison, verrouiller le téléphone 2 minutes, reprendre.
- **Fichiers** : `apps/backend/src/main.ts`, `apps/backend/src/common/cors.ts`,
  `apps/frontend/vite.config.ts`, `apps/frontend/src/games/*/services/`,
  `package.json`, `Dockerfile`, `compose.yml`

## Étape 3 — Corrections des quatre jeux du hub

- **Statut** : à faire
- **Échéance** : 14 décembre
- **Exigences** : E4, E5, E6, E7
- **Prérequis** : étape 2 validée
- **Livrable** : tous les points bloquants de la revue corrigés pour
  Undercover, Spyfall, Faux-Culte et Tout Pile ; Tout Pile à 60 questions
  sourcées au moins.
- **Tests** : un e2e de partie complète par jeu. Manuel (Kévin) : relire les
  questions ajoutées.
- **Fichiers** : le rapport de revue, `apps/*/src/games/`,
  `apps/frontend/src/games/tout-pile/data/README.md`

## Étape 4 — When I Dream dans le hub

- **Statut** : à faire
- **Échéance** : 16 décembre
- **Exigences** : E1, E8
- **Prérequis** : étape 2 validée
- **Livrable** : When I Dream accessible depuis l'accueil. Son serveur est
  séparé et sans NestJS : le garder tel quel derrière la même adresse, sans le
  réécrire, sauf si la revue montre un blocage.
- **Tests** : tests du serveur de When I Dream ; e2e accueil → partie → scores.
- **Fichiers** : `E:/source/when-I-dream/apps/`,
  `apps/frontend/src/hub/HubPage.tsx`, `compose.yml`

## Étape 5 — Time's Up

- **Statut** : à faire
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

- **Statut** : à faire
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

- **Statut** : à faire
- **Échéance** : 21 décembre
- **Exigences** : E11
- **Prérequis** : étape 5 validée
- **Livrable** : un téléphone sur le front, en paysage, minuteur, trouvé ou
  passé, score ; réutilise les cartes et le minuteur de Time's Up.
- **Tests** : logique du score ; e2e en paysage. Manuel (Kévin) : lisible à
  2 mètres.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/frontend/src/games/times-up/`

## Étape 8 — Blind Test

- **Statut** : à faire
- **Échéance** : 23 décembre
- **Exigences** : E12
- **Prérequis** : étape 3 validée
- **Livrable** : buzzer sur chaque téléphone, l'animateur valide ou refuse,
  scores ; réutilise le buzzer de Faux-Culte. Aucune musique dans l'appli.
- **Tests** : deux buzz presque simultanés donnent un seul gagnant ; e2e à
  3 joueurs et un animateur. Manuel (Kévin) : préparer la playlist.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/*/src/games/fauxculte/`

## Étape 9 — Une famille en or

- **Statut** : à faire
- **Échéance** : 26 décembre
- **Exigences** : E13
- **Prérequis** : étape 2 validée
- **Livrable** : tableau des réponses piloté par l'animateur, trois fautes, vol
  des points ; 20 questions aux scores inventés, sans vrai sondage.
- **Tests** : fautes, vol et total ; e2e d'une manche. Manuel (Kévin) : relire
  les questions.
- **Fichiers** : `docs/NOUVEAU_JEU.md`, `apps/frontend/src/games/tout-pile/`

## Étape 10 — Répétition générale et gel

- **Statut** : à faire
- **Échéance** : 28 décembre
- **Exigences** : E1 à E13, pour les jeux livrés
- **Prérequis** : étapes 3 et 4 validées ; les jeux non finis au 27 décembre
  sont masqués de l'accueil
- **Livrable** : défauts de la répétition corrigés, règle en une phrase pour
  chaque jeu, lancement de secours sur le PC si le NAS tombe, essayé. Ensuite, corrections
  bloquantes seulement.
- **Tests** : `npm test`. Manuel (Kévin) : une partie de chaque jeu avec de
  vrais téléphones, à l'emplacement et sur le réseau prévus si possible.
- **Fichiers** : `apps/frontend/src/hub/HubPage.tsx`, `docs/rapports/`

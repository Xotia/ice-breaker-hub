# 0003 — When I Dream dans le processus du hub

Date : 2026-12-17. Statut : acceptée. Précise 0001 (« serveur séparé, derrière
la même adresse »).

- **Code copié dans le dépôt** : `apps/when-i-dream/` (`server`, `web`,
  `shared`). Le NAS se déploie par `git pull` du hub : le jeu doit y être.
  Source : la copie de travail de `/home/coder/projects/when-i-dream`, dont les
  dossiers `apps/` et `packages/` ne sont pas versionnés dans son propre git.
- **Même processus, même port** : le backend charge le serveur du jeu par un
  `import()` dynamique (module ESM, backend en CommonJS) et l'accroche à son
  serveur HTTP, sur le chemin Socket.IO `/when-i-dream/socket.io`. Écarté : un
  second processus derrière un relais, qui demandait un lanceur, un proxy
  WebSocket et deux processus à surveiller.
- **Logique du jeu inchangée** : les gestionnaires d'événements sont déplacés
  tels quels dans `attachWhenIDream`. Seuls changent le chemin des données, la
  durée de la nuit réglable (`WHEN_I_DREAM_NIGHT_MS`, pour les e2e) et la
  suppression de l'entrée autonome (express, cors).
- **Front séparé** : son build Vite est servi sous `/when-i-dream/` ; la carte
  de l'accueil y mène par un chargement de page complet. Il n'utilise pas
  `gameConnection.ts` : il garde sa propre reconnexion, la plus solide des
  jeux revus le 7 décembre.
- **Pas de PWA** : le service worker est retiré, pour qu'aucun téléphone ne
  garde une version périmée après un déploiement.
- **Transport** : WebSocket permis, comme dans le jeu d'origine (le
  long-polling de 0001 ne concerne que la connexion commune des autres jeux).

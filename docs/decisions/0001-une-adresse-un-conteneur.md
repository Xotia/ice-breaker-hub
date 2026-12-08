# 0001 — Une adresse, un conteneur, en long-polling

Date : 2026-12-08. Statut : acceptée.

- **Stack** : celle du hub existant (React, NestJS, Socket.IO, SQLite). Cinq
  jeux y tournent ou s'y rattachent, et le délai est court.
- **Une adresse** : le backend sert le front compilé. Le front n'appelle que des
  chemins relatifs ; en développement, Vite relaie vers le port 3000.
- **Une connexion commune** (`apps/frontend/src/hub/gameConnection.ts`) : à
  chaque connexion le joueur rejoint sa partie, et l'écran est couvert tant que
  ce n'est pas fait. Un nouveau jeu en réseau doit l'utiliser.
- **Long-polling seulement** : les trois jeux partagent une connexion, et
  l'option posée par Spyfall s'appliquait déjà à tous. C'est ce mode qui a
  fonctionné sur de vrais téléphones le 2026-12-08.
- **Base sans volume** : les parties sont jetables. Un redémarrage les garde, un
  redéploiement les efface.
- **When I Dream** (étape 4) : son serveur reste séparé, placé derrière la même
  adresse.

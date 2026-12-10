# 0002 — Fin de partie et départs, mécanisme commun

Date : 2026-12-09. Statut : acceptée.

- **Un service commun** : `SessionMembershipService` (`apps/backend/src/auth/membership/`)
  porte départ définitif, fin de partie et passation de l'hôte, sans connaître
  un jeu ni un namespace Socket.IO. Chaque gateway émet ses propres événements
  à partir de ses résultats. Côté front, `apps/frontend/src/hub/` fournit la
  sortie (`GameExitControls`, avec confirmation) et l'avis de changement d'hôte.
- **Départ ≠ coupure** : `Player.leftAt` marque un départ définitif
  (`leave-game`) ; une coupure ne retire personne et n'émet que `players-updated`.
  Un parti qui revient avec le même pseudo est réinscrit comme nouvel arrivant.
- **Fin** : `Session.endedAt`. L'hôte peut la demander à tout moment
  (`end-game`) ; elle est aussi automatique sous **3 joueurs** restants une fois
  une manche lancée (seuil passé par chaque jeu, 3 pour Undercover et Spyfall).
  Une manche en cours est annulée sans points ; le classement final
  (`game-ended`) est diffusé, puis les sockets quittent la room.
- **Hôte** : le successeur est le premier joueur connecté et non parti dans
  **l'ordre d'arrivée** (`joinedAt`). Si l'hôte quitte, la main passe aussitôt.
  S'il est seulement coupé, il garde son rôle **60 s** (`HOST_GRACE_MS` pour les
  tests), puis la main passe. Les minuteurs sont en mémoire, comme le reste de
  l'état d'une partie jetable (voir 0001).
- **Contrat** : les noms d'événements (`leave-game`, `end-game`, `game-ended`,
  `host-changed`, `players-updated`, `player-left`) sont communs ; Spyfall les
  reprend tels quels.
- **Spyfall** (2026-12-10, étape 3 bis) : même service, même file, mêmes
  événements. Règle propre au jeu : l'imposteur qui quitte avant la fin du vote
  annule la manche sans points (`spyfall_round.cancelled`) ; pendant sa
  devinette, la manche se termine sans point bonus. Un innocent qui quitte
  emporte ses votes et ceux qui le désignaient.

# Rank King — règles du jeu

Rank King se joue de 4 à 10 joueurs, chacun sur son téléphone, dans la même
pièce. L'énoncé (E10 : « le Roi classe les joueurs selon un thème secret, les
autres devinent le thème ») ne fixe pas le détail : les choix ci-dessous sont
des choix de conception, à confirmer ou changer.

## Déroulé d'une manche

1. **Le Roi.** Un joueur est le Roi de la manche. Il est seul à recevoir un
   thème secret, par exemple « Qui survivrait le mieux sur une île déserte ? ».
2. **Le classement.** Le Roi classe **tous les autres joueurs**, du premier au
   dernier, selon ce thème. Sur téléphone, il déplace chaque joueur avec les
   boutons ▲ et ▼, puis valide.
3. **Le vote.** Le classement est montré à tous **sans le thème**. Les autres
   joueurs choisissent le thème parmi 4 propositions : le vrai et 3 leurres
   tirés des autres thèmes, dans un ordre mélangé. Le Roi ne vote pas. Chacun
   peut changer son choix tant que le vote est ouvert. Le vote se ferme dès que
   tous les joueurs connectés ont voté, ou quand l'hôte appuie sur « Clore le
   vote » (avec confirmation s'il manque des votes).
   **Chrono** : sans chrono par défaut. L'hôte peut régler 30, 45, 60, 90 ou
   120 secondes dans la salle d'attente ; le vote se ferme alors au plus tard à
   la fin du temps, et le bouton « Clore le vote » n'apparaît pas. Le téléphone
   de l'hôte joue les tics et le son de fin.
4. **La révélation.** Le thème réel est affiché, avec les joueurs qui l'ont
   trouvé et les points gagnés.

## Points

- +2 par joueur qui a trouvé le thème.
- Le Roi marque +1 par joueur qui a trouvé (un classement lisible est
  récompensé), jamais plus que le nombre de devineurs.
- Personne n'a trouvé : personne ne marque.
- Le classement général s'affiche à la fin de la partie.

## Rotation et nombre de manches

- Chaque joueur est Roi une fois avant que quiconque le soit deux. Le premier
  Roi est le premier arrivé dans la partie.
- Par défaut, il y a autant de manches que de joueurs, 6 au plus. L'hôte peut
  choisir de 1 à 10 manches dans la salle d'attente, avant de lancer.
- Un thème n'est jamais joué deux fois dans la même partie (80 thèmes).
- Après la dernière manche, l'hôte affiche le classement final.

## Départs, coupures, hôte

- **Le Roi quitte la partie** pendant sa manche : la manche est annulée, sans
  point. Elle est rejouée avec un autre Roi et un autre thème (l'ancien thème
  est révélé aux joueurs, puis écarté).
- **Un joueur classé ou votant quitte** : il disparaît du vote, la manche
  continue. S'il avait voté, son vote est retiré.
- **Sous 4 joueurs** en cours de partie, la partie se termine et le classement
  est affiché.
- **« Passer cette manche »** (hôte, pendant le classement) annule la manche si
  le Roi ne répond plus. Il n'y a pas de minuteur pendant que le Roi classe.
- Un téléphone coupé ou verrouillé retrouve sa manche en revenant : le Roi
  retrouve son thème, les autres leur vote.
- « Fin de la partie » (hôte) et « Quitter la partie » (tous) fonctionnent
  comme dans Undercover et Spyfall. Si l'hôte quitte, le joueur suivant devient
  hôte.

## Confidentialité du thème

Le serveur n'envoie le thème qu'au téléphone du Roi, jamais à la salle de
jeu. Les autres joueurs ne reçoivent, avant la révélation, que les 4
propositions mélangées : ni le thème, ni la position de la bonne réponse. La
liste des 80 thèmes n'est exposée par aucune route. Tests : unitaires sur la
projection envoyée à un non-Roi, e2e sur les messages reçus par les autres
téléphones, y compris après rechargement.

## Où est le code

- Types et événements : `shared-rank-king/src/`
- Règles pures (tirage, rotation, vote, score) :
  `apps/backend/src/games/rank-king/game/rank-king-game.logic.ts`
- Les 80 thèmes : `apps/backend/src/games/rank-king/data/rank-king-themes.ts`
- Écrans : `apps/frontend/src/games/rank-king/`
- Variable d'environnement, pour les tests : `RANK_KING_VOTE_MS` remplace la
  durée d'un chrono réglé (10 000 en e2e) ; sans effet sans chrono

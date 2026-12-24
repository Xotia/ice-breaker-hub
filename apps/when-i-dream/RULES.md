# Règles du jeu — When I Dream

> Ce document décrit les règles du jeu de société "When I Dream" (Repos Production) telles
> qu'implémentées par cette application. Il fait foi pour toute question de logique de jeu.
> Ne pas modifier une règle ici sans validation explicite de l'utilisateur (voir section
> "Historique des décisions" en bas de fichier).

## Sources

- [UltraBoardGames — When I Dream Game Rules](https://www.ultraboardgames.com/when-i-dream/game-rules.php)
- [GameRules.com — When I Dream](https://gamerules.com/rules/when-i-dream/)
- [BoardGameGeek — When I Dream](https://boardgamegeek.com/boardgame/198454/when-i-dream)
- Livret officiel (référence, non extrait automatiquement — PDF scanné) :
  https://cdn.1j1ju.com/medias/e5/06/28-when-i-dream-rule.pdf
- Répartition exacte des cartes Esprit par nombre de joueurs : fournie directement par
  l'utilisateur (propriétaire du jeu physique), le 2026-08-01.

## Contexte d'usage de cette application

Cette application est un **compagnon de jeu en présentiel** : tous les joueurs sont physiquement
dans la même pièce et se parlent à voix haute, exactement comme dans le jeu physique. L'application
ne transmet aucun indice à la place des joueurs — elle gère uniquement : les rôles secrets, le
tirage des cartes de Rêve, le minuteur, le placement des cartes (côté Fée / côté Croquemitaine) et
le calcul des scores.

Le contenu exact des 110 cartes de Rêve du jeu original (mots précis, illustrations) est protégé
par le droit d'auteur et **n'est pas reproduit** dans cette application. Une liste de 180 mots
originaux, répartis en 6 catégories thématiques (objets, lieux, personnages, émotions,
phénomènes, actions) et 3 niveaux de difficulté, est disponible dans
[`data/dream-cards.json`](data/dream-cards.json).

## Composants (jeu physique, pour référence)

- 11 cartes Esprit du Rêve : 5 Fées, 4 Croquemitaines, 2 Marchands de sable
- 110 cartes Rêve recto-verso (4 Éléments par carte)
- 104 jetons de score
- 1 plateau, 1 lit, 1 tête de lit, 1 masque de sommeil, 1 sablier de 2 minutes

## Joueurs et manches

- De 4 à 10 joueurs.
- Le nombre de manches est égal au nombre de joueurs : chaque joueur est Rêveur exactement une
  fois par partie.
- Le premier Rêveur est tiré au hasard à chaque partie, « Rejouer » compris (dans le jeu
  physique : le joueur le plus âgé). Ensuite, le rôle de Rêveur tourne (ordre de table, en
  boucle à partir de lui) jusqu'à ce que tout le monde soit passé.

## Rôles

- **Rêveur** : porte le masque de sommeil pendant la phase de Nuit. Ne connaît pas les rôles des
  autres joueurs. Ne reçoit jamais de carte Esprit.
- **Fée** (bon esprit) : veut que le Rêveur devine correctement l'Élément.
- **Croquemitaine** (mauvais esprit) : veut que le Rêveur se trompe ou ne devine pas.
- **Marchand de sable** (trickster) : gagne des points si le nombre de cartes côté Fée est égal
  au nombre de cartes côté Croquemitaine à la fin de la manche.

### Table de répartition des cartes Esprit par nombre de joueurs

Pour une partie à N joueurs, N cartes Esprit sont préparées (mélangées par le Rêveur) selon la
table ci-dessous. Le Rêveur en distribue une, face cachée, à **chacun des (N−1) autres joueurs** ;
**la carte restante (la N-ième) est posée face cachée sur la table et ne doit être consultée par
personne** — elle ne représente aucun joueur.

| Joueurs (N) | Fées | Croquemitaines | Marchands de sable | Total cartes préparées |
|---|---|---|---|---|
| 4  | 1 | 1 | 2 | 4 |
| 5  | 2 | 1 | 2 | 5 |
| 6  | 3 | 2 | 1 | 6 |
| 7  | 3 | 2 | 2 | 7 |
| 8  | 4 | 3 | 1 | 8 |
| 9  | 4 | 3 | 2 | 9 |
| 10 | 5 | 4 | 1 | 10 |

#### Extrapolation au-delà de 10 joueurs (validée par l'utilisateur le 2026-08-01)

Formule dérivée de la table ci-dessus (vérifiée exacte sur les 7 valeurs N=4 à N=10), utilisée
pour toute partie de plus de 10 joueurs :

- `Croquemitaines(N) = floor((N − 2) / 2)`
- `Marchands de sable(N) = 1 si N est pair et N ≥ 6, sinon 2`
- `Fées(N) = N − Croquemitaines(N) − Marchands de sable(N)`

Exemple : N=11 → 5 Fées, 4 Croquemitaines, 2 Marchands de sable.

Cette table et cette formule sont aussi disponibles sous forme structurée dans
[`data/spirit-cards.json`](data/spirit-cards.json).

## Déroulement d'une manche

Une manche se compose de deux phases : **Nuit** puis **Jour**.

### Phase de Nuit

1. Le Rêveur mélange les N cartes Esprit correspondant au nombre de joueurs et en distribue une,
   face cachée, à chacun des (N−1) autres joueurs ; la carte restante reste face cachée sur la
   table, non consultée. Le Rêveur met son masque de sommeil.
2. Une carte de Rêve est tirée et révèle 4 Éléments possibles ; un seul Élément est visible/actif
   pour cette manche (les esprits voient tous le même Élément).
3. Le sablier de la nuit est lancé. Il dure **2 minutes** (la durée officielle) par défaut ;
   en salle d'attente, l'hôte peut choisir 1 min, 1 min 30, 2 min ou 3 min pour toute la partie
   (réglage visible de tous, gardé pour « Rejouer »). Le téléphone de l'arbitre, et lui seul, joue un tic chaque
   seconde, plus aigu dans les 10 dernières, puis un ding (avec vibration sur Android) quand le
   temps est écoulé. Le son suit le relais d'arbitre.
4. **Un seul esprit est l'arbitre pour toute la nuit** : celui qui suit le Rêveur dans l'ordre
   des joueurs. L'application indique son nom. Les indices tournent à l'oral autour de la table,
   chacun avec **un indice d'un seul mot** décrivant l'Élément actif :
   - L'indice ne peut pas être dérivé du mot de l'Élément (même racine).
   - L'indice ne peut pas sonner comme l'Élément ni en être une traduction directe.
   - Il n'y a **aucune limite de temps individuelle** par indice : seul le sablier global de
     la nuit contraint la manche.
5. À tout moment, le Rêveur peut interrompre pour proposer une réponse (une seule proposition à
   la fois). L'arbitre seul a les trois boutons :
   - **« Le Rêveur a trouvé ! »** → la carte est placée côté **Fée** (jaune).
   - **« Mauvaise réponse »** → la carte est placée côté **Croquemitaine** (bleu).
   - **« Passer le mot »** (le Rêveur dit « Je passe », ou le mot est abandonné) → la carte est
     placée côté **Croquemitaine** et **un autre mot est tiré**.
   - Si le temps s'écoule, le mot affiché et pas encore jugé ne compte pour personne : aucun
     côté, aucun point. Un appui de l'arbitre reçu avant la fin compte ; reçu après, il est
     ignoré.
6. Chaque bouton tire un nouveau mot ; l'arbitre reste le même. Il change seulement quand le
   Rêveur change. Juste après un nouveau mot, les boutons restent inactifs un court instant
   (0,8 s) pour qu'un second appui involontaire ne juge pas le mot suivant.
7. Un arbitre déconnecté ou parti est aussitôt remplacé par le joueur connecté suivant. Le
   remplaçant garde les boutons jusqu'à la fin de la manche, même si le premier revient, sauf
   s'il part à son tour.

**Historique des mots jugés.** Pour que chacun puisse vérifier l'arbitre, tous les esprits
(arbitre compris) voient en direct les mots jugés de la manche avec la décision (« Trouvé »,
« Mauvaise réponse » ou « Passé »), le dernier mis en avant puis les précédents, du plus récent
au plus ancien. Ils le consultent encore pendant le récit, et tous les joueurs avec les scores.
La carte en cours quand le sablier se termine n'a pas été jugée : elle n'y figure pas, ni dans
les compteurs, les scores ou le récit. Les compteurs et les scores correspondent donc exactement
à l'historique. Il repart à zéro à chaque manche. Aucun bouton n'annule une décision.

Le Rêveur ne reçoit aucun mot de l'application, ni cet historique, avant les scores.

### Phase de Jour

1. Le Rêveur retire son masque et raconte son rêve à voix haute, en essayant de citer tous les
   Éléments qu'il a devinés (placés côté Fée). Il ne voit pas la liste. L'arbitre de la
   Nuit coche les mots cités puis valide ; les autres esprits voient les coches en direct. La
   liste est montrée au Rêveur avec les scores. Si aucun mot n'a été trouvé, l'arbitre
   continue simplement.
2. Les cartes Esprit sont révélées (chaque joueur montre son rôle).
3. Les scores de la manche sont calculés (voir ci-dessous) puis ajoutés au score cumulé de la
   partie.
4. Le rôle de Rêveur passe au joueur suivant pour la manche suivante.

## Scoring

À la fin de chaque manche :

| Rôle | Points |
|---|---|
| Rêveur | 1 point par carte côté Fée (jaune) ; **+2 points bonus** s'il a cité tous les Éléments côté Fée pendant son récit |
| Fée | 1 point par carte côté Fée (jaune) |
| Croquemitaine | 1 point par carte côté Croquemitaine (bleu) |
| Marchand de sable | Si le nombre de cartes côté Fée == nombre de cartes côté Croquemitaine : 1 point par carte côté Fée **+2 points bonus**. Sinon : 0 point. |

### Règles explicitement tranchées (aucune ambiguïté restante)

- **Indice invalide** : aucune pénalité de score n'existe. Les joueurs le règlent à l'oral ;
  l'arbitre peut passer le mot (bouton "Passer le mot").
- **Limite de temps par indice** : il n'y en a pas. Seul le sablier de manche (2 minutes par défaut) compte.
- **Égalité en fin de partie** : aucun mécanisme de départage. Si plusieurs joueurs terminent
  à égalité au score cumulé le plus élevé, la victoire est partagée entre eux.

## Départs

- Tous les écrans d'une partie ont une porte « Quitter la partie », avec confirmation.
- Si le Rêveur quitte avant la fin de la Nuit, la manche est annulée, sans point. Une simple
  coupure de son téléphone n'arrête rien.
- Sous 4 joueurs, la manche en cours se termine, puis la partie s'arrête.
- Un hôte parti est remplacé.

## Fin de partie

La partie se termine après que chaque joueur a été Rêveur exactement une fois. Le ou les
joueurs avec le score cumulé le plus élevé remportent la partie (égalité possible, non
départagée — voir ci-dessus).

## Historique des décisions

- 2026-08-01 — Répartition des cartes Esprit par nombre de joueurs (4 à 10) fournie par
  l'utilisateur ; intégrée telle quelle dans la table ci-dessus.
- 2026-08-01 — Clarification : pour N joueurs, N cartes Esprit sont préparées ; le Rêveur en
  distribue une à chacun des (N−1) autres joueurs, la carte restante reste face cachée sur la
  table sans être consultée (le Rêveur ne reçoit jamais de carte).
- 2026-08-01 — Formule d'extrapolation au-delà de 10 joueurs validée par l'utilisateur (voir
  section "Extrapolation au-delà de 10 joueurs").
- 2026-08-01 — Utilisateur confirme : pas de pénalité pour indice invalide (bouton "Passer le
  mot" à prévoir), pas de limite de temps par indice, pas de départage en cas d'égalité finale.
- 2026-08-01 — Mode d'usage de l'app tranché : compagnon de jeu en présentiel (indices donnés
  à voix haute, pas de saisie de texte pour les indices).
- 2026-12-23 — Décisions de Kévin : un seul arbitre par mot, qui change à chaque mot ;
  « Passer le mot » met le mot côté Croquemitaine et en tire un autre (il ne passe plus
  seulement le tour d'indice, donné à l'oral) ; le Rêveur ne voit pas les mots pendant son
  récit ; le dernier arbitre coche les mots cités (le Rêveur ne saisit plus de nombre).
- 2026-12-23 — Précision de Kévin, qui remplace « un arbitre par mot » : l'arbitre ne change
  plus à chaque mot. Le joueur qui suit le Rêveur garde les trois boutons pendant toute sa
  nuit puis coche le récit ; il change seulement avec le Rêveur. En cas d'absence, le suivant
  connecté le remplace jusqu'à la fin de la manche.
- 2026-12-23 — Demande de Kévin : les autres joueurs doivent pouvoir vérifier que l'arbitre ne
  se trompe pas et ne triche pas. Ajout de l'historique des mots jugés, visible des esprits
  pendant la nuit et le récit, de tous avec les scores, jamais du Rêveur avant. Pas de bouton
  d'annulation.
- 2026-12-23 — Décision de Kévin : quand le temps de la nuit est écoulé, le mot encore affiché
  et non jugé ne compte plus pour personne (il allait côté Croquemitaine). Un appui de l'arbitre
  arrivé après la fin est ignoré.
- 2026-12-24 — Demandes de Kévin : le premier Rêveur est tiré au hasard à chaque partie (c'était
  toujours l'hôte) ; l'écran de nuit de l'arbitre ne répète plus qu'il garde les boutons.
- 2026-12-24 — Demande de Kévin : sons du sablier sur le seul téléphone de l'arbitre (les joueurs
  sont dans la même pièce). Le décompte part du temps restant envoyé par le serveur, pas de
  l'heure du téléphone.

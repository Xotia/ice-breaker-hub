# Undercover - Règles du Jeu

## Vue d'ensemble

Undercover est un jeu de déduction sociale par les mots, **joué à l'oral** :
les joueurs sont ensemble (ou en appel vocal) et donnent leurs indices à
voix haute. L'application distribue les mots et les rôles, gère l'ordre de
parole, le vote et les scores ; elle ne contient aucune saisie de texte
d'indice, et il n'existe pas de « mode en ligne » écrit. La majorité des
joueurs (les **Civils**) reçoivent le même mot secret. Une minorité
(les **Undercover**) reçoivent un mot différent mais proche du mot des civils
(par exemple Café / Thé). Un joueur peut en plus être **Mr. White**, qui ne
reçoit aucun mot. Chacun décrit son mot à tour de rôle sans jamais le
prononcer, puis le groupe vote pour éliminer un suspect, jusqu'à ce qu'une
faction l'emporte.

## Rôles

| Rôle           | Effectif                | Mot reçu                              |
| -------------- | ------------------------ | -------------------------------------- |
| **Civil**      | La majorité               | Mot A                                  |
| **Undercover** | 1 ou plus                 | Mot B (proche du mot A, ex. Café/Thé)  |
| **Mr. White**  | 0 ou 1 maximum             | Aucun mot                               |

Les Undercover et Mr. White forment ensemble la faction des **Infiltrés**,
même s'ils ne se connaissent pas entre eux en jeu.

## Objectif par rôle

- **Civils** : identifier et éliminer par le vote tous les Undercover et
  Mr. White.
- **Undercover** : décrire un mot différent du mot des civils sans se faire
  démasquer, jusqu'à ce qu'il ne reste qu'un Civil.
- **Mr. White** : improviser sans aucun indice sur le mot, se fondre dans le
  groupe, et — s'il est démasqué — deviner le mot des civils pour gagner
  instantanément.

## Rôle de l'hôte

L'hôte est le joueur qui a créé la partie. Il configure la partie, la lance,
puis **clôt chaque tour d'indices avec le bouton « Passer au vote »** (seul
moyen de passer de la phase des indices au vote) et relance une manche à la
fin. Il garde ce bouton **même s'il est éliminé** : la manche ne reste jamais
bloquée. Les autres joueurs éliminés observent la partie.

## Mise en place

Dans le salon d'attente, avant de lancer la partie, l'hôte choisit
manuellement :

- le **nombre d'Undercover** ;
- s'il inclut **Mr. White** (case à cocher, 0 ou 1 maximum).

Il n'y a pas de calcul automatique du nombre d'Infiltrés selon le nombre de
joueurs : c'est un choix manuel de l'hôte.

**Contraintes** :

- Minimum **3 joueurs**.
- La configuration compte au moins **1 Infiltré** (Undercover ou Mr. White) et
  laisse au moins **2 Civils** : sinon la manche serait gagnée dès la
  distribution. Si des départs la rendent injouable, l'hôte la corrige en fin
  de manche, avant de lancer la suivante.

## Déroulement d'une manche

Une **manche** correspond à une distribution de mots et de rôles. Elle peut
contenir **plusieurs tours** d'indices/vote successifs, avec les mêmes mots et
les mêmes rôles, jusqu'à ce qu'une faction gagne.

### 1. Révélation des rôles

Chaque joueur voit brièvement son mot en privé (ou la mention « Mr. White »
s'il n'a pas de mot). Ce rôle reste ensuite affiché en permanence dans un
badge compact pendant toute la manche : pas besoin de le mémoriser.

### 2. Indices à voix haute (Tour N)

Un ordre de passage est tiré au sort en début de manche (Mr. White n'est
jamais le premier à parler) et affiché à l'écran. Chaque joueur actif décrit
son mot **à voix haute**, à son tour, avec un mot ou une courte phrase,
**sans jamais dire le mot lui-même**. Les joueurs déjà éliminés sont sautés.
Mr. White doit improviser sans aucun indice. Rien n'est saisi dans
l'application : quand tout le monde a parlé, l'hôte appuie sur
« Passer au vote ».

### 3. Vote

Dès que l'hôte a appuyé sur « Passer au vote », le vote a lieu :
chaque joueur actif désigne simultanément un suspect. La résolution est
100 % automatique dès que tout le monde a voté.

- **Égalité** (pas de majorité stricte) : personne n'est éliminé. Un
  nouveau tour d'indices démarre directement (Tour N+1) — pas de
  sous-phase de bris d'égalité.
- **Majorité claire** : le joueur désigné est éliminé.
  - Si l'éliminé est **Mr. White**, il a une chance unique de deviner le
    mot des civils.
    - La comparaison ignore les majuscules, les accents, les espaces, les tirets
      et les apostrophes (« cafe » vaut « Café »). Le pluriel compte.
    - **Bonne réponse** → victoire immédiate des Infiltrés (Undercover +
      Mr. White).
    - **Mauvaise réponse** → la partie vérifie la condition de victoire
      normale (voir ci-dessous).
    - Dans les deux cas, tous les joueurs voient « Mr. White a proposé
      « MOT » : bonne réponse ! » (ou « mauvaise réponse. »), jusqu'à la fin de
      la manche et dans ses résultats, même après un rechargement. Le mot des
      civils n'est révélé qu'en fin de manche. La proposition est limitée à
      100 caractères.
  - Sinon, la partie vérifie directement la condition de victoire normale.

## Conditions de victoire

- **Les Civils gagnent** quand tous les Undercover et Mr. White (s'il est
  en jeu) ont été éliminés.
- **Les Infiltrés gagnent** quand il ne reste qu'**1 Civil** (ou aucun) parmi
  les vivants, avec au moins un Undercover ou Mr. White en jeu, ou quand
  Mr. White trouve le mot des civils.
- **Sinon la manche continue**, avec les mêmes mots et les mêmes rôles, même
  si les Infiltrés sont aussi nombreux ou plus nombreux que les Civils.

> À 3 joueurs avec 1 Undercover, éliminer un Civil termine la manche. Des votes
> à égalité répétés ouvrent un nouveau tour à chaque fois ; l'hôte peut toujours
> mettre fin à la partie.

## Score

À la fin de chaque manche, chaque joueur dont le rôle appartient à la
faction gagnante marque **1 point** :

- victoire civile → chaque Civil marque 1 point ;
- victoire des Infiltrés → chaque Undercover et Mr. White marque 1 point.

Cela vaut aussi pour les joueurs déjà éliminés durant la manche s'ils
appartiennent à la faction gagnante : le score n'est pas conditionné à
avoir survécu jusqu'au bout.

Les scores sont cumulés manche après manche dans la même session.

## Nouvelle manche

Après la révélation des résultats, l'hôte peut relancer une nouvelle
manche : nouveaux mots, nouveaux rôles, nouvel ordre de description.

## Fin de la partie et départs

### Fin de la partie

L'hôte peut mettre fin à la partie **à tout moment** (salle d'attente
comprise), après confirmation. Tous les joueurs voient alors le classement
final (les scores cumulés de la session), puis reviennent à l'accueil du jeu
avec un bouton. Une manche en cours est annulée : elle ne rapporte aucun
point.

La partie se termine aussi d'elle-même quand il reste **moins de 3 joueurs**
(joueurs partis non comptés), une fois une manche lancée. Le classement
final s'affiche de la même façon. Un joueur qui revient sur une partie
terminée (rechargement, reconnexion) voit ce classement.

### Quitter la partie

Tout joueur peut quitter la partie, en salle d'attente comme en cours de
partie, après confirmation. Il disparaît de la liste des joueurs et ne reçoit
plus de rôle aux manches suivantes. Ses points déjà gagnés restent au
classement final.

Un départ **en pleine manche compte comme une élimination** :

- la victoire est recalculée (les infiltrés gagnent s'il ne reste qu'un civil,
  les civils si le dernier infiltré part) ;
- les votes du tour en cours qui visaient le partant sont supprimés : ceux
  qui avaient voté pour lui revotent ; son propre vote est supprimé ;
- le vote se termine tout de suite s'il n'attendait plus que lui ;
- Mr. White qui part ne devine pas : pendant sa devinette, c'est une
  devinette ratée, puis la victoire est recalculée ;
- si un autre joueur part pendant la devinette de Mr. White, son départ est
  enregistré mais la victoire n'est pas calculée tout de suite : Mr. White
  garde sa devinette. Ensuite, une bonne réponse donne la victoire aux
  Infiltrés ; sinon la victoire est calculée sur les effectifs, départ
  compris. Sous 3 joueurs restants, la partie se termine quand même.

### Hôte absent

- Si l'hôte **quitte** la partie, la main passe aussitôt au joueur suivant
  dans l'ordre d'arrivée, parmi les joueurs connectés. Il en est averti
  (« Vous êtes maintenant l'hôte de la partie. »).
- Une simple **coupure** (écran verrouillé, réseau perdu) ne retire personne.
  Un hôte coupé garde son rôle **60 secondes** ; s'il revient avant, rien ne
  change, sinon la main passe au joueur suivant selon la même règle.

## Exemple de partie

### Configuration

4 joueurs, 1 Undercover, Mr. White activé.

- **Mot des civils** : « Plage »
- **Mot des Undercover** : « Montagne »
- Joueur 1 : Civil (« Plage »)
- Joueur 2 : Undercover (« Montagne »)
- Joueur 3 : Civil (« Plage »)
- Joueur 4 : Mr. White (aucun mot)

### Tour 1 — Indices (dits à voix haute)

- **Joueur 1** : « On y va souvent en été. »
- **Joueur 2** : « On peut y faire de la randonnée. » _(pense encore
  décrire « Plage », mais son mot est « Montagne »)_
- **Joueur 3** : « On s'y allonge sur une serviette. »
- **Joueur 4 (Mr. White)** : « C'est un endroit qu'on adore visiter en
  vacances. » _(reste volontairement vague, improvise sans indice)_

### Tour 1 — Vote

Les votes se répartissent entre Joueur 2 et Joueur 4, sans majorité claire
→ **égalité, personne n'est éliminé**. Un nouveau tour de description
démarre directement (Tour 2).

### Tour 2 — Description et vote

Après un deuxième tour de descriptions plus précises, une majorité se
dégage cette fois sur le Joueur 2. Il est éliminé : c'était bien
l'**Undercover**.

### Vérification de victoire

Survivants : Joueur 1 (Civil), Joueur 3 (Civil), Joueur 4 (Mr. White).
Il reste 2 Civils et 1 Infiltré → aucune faction n'a encore gagné, un nouveau
tour de description/vote démarre entre les survivants.

Si, à un tour ultérieur, il ne restait plus qu'1 Civil et Mr. White, les
Infiltrés gagneraient immédiatement, sans nouveau vote.

## Conseils stratégiques

### Pour les Civils

- Donnez des descriptions précises mais pas trop explicites au premier
  tour, pour ne pas trahir le mot trop vite.
- Comparez les descriptions entre elles : un Undercover décrit souvent un
  mot légèrement différent, ce qui crée de petites incohérences.
- Ne votez pas trop vite en cas de doute : un tour supplémentaire de
  description donne souvent plus d'indices.

### Pour les Undercover

- Écoutez les premières descriptions avant de parler si votre position
  dans l'ordre le permet, pour ajuster la vôtre.
- Restez proche du champ lexical général sans copier une description déjà
  entendue mot pour mot.
- Chaque Civil éliminé (par erreur de vote ou confusion) vous rapproche de la
  victoire : il suffit qu'il n'en reste qu'un.

### Pour Mr. White

- Restez volontairement vague sans paraître suspect : misez sur des
  phrases qui pourraient s'appliquer à beaucoup de mots.
- Repérez le champ lexical qui revient chez plusieurs joueurs pour
  préparer une hypothèse sur le mot des civils, au cas où vous seriez
  démasqué.
- Si vous êtes éliminé, ne paniquez pas : votre tentative de deviner le
  mot des civils est une seconde chance de victoire immédiate.

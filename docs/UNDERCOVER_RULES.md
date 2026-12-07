# Undercover - Règles du Jeu

## Vue d'ensemble

Undercover est un jeu de déduction sociale par les mots. La majorité des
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
  démasquer, jusqu'à égaler ou dépasser en nombre les civils survivants.
- **Mr. White** : improviser sans aucun indice sur le mot, se fondre dans le
  groupe, et — s'il est démasqué — deviner le mot des civils pour gagner
  instantanément.

## Mise en place

Dans le salon d'attente, avant de lancer la partie, l'hôte choisit
manuellement :

- le **nombre d'Undercover** ;
- s'il inclut **Mr. White** (case à cocher, 0 ou 1 maximum).

Il n'y a pas de calcul automatique du nombre d'Infiltrés selon le nombre de
joueurs : c'est un choix manuel de l'hôte.

**Contraintes** :

- Minimum **3 joueurs**.
- La configuration doit toujours laisser au moins **1 Civil** (nombre
  d'Undercover + Mr. White < nombre total de joueurs).

## Déroulement d'une manche

Une **manche** correspond à une distribution de mots et de rôles. Elle peut
contenir **plusieurs tours** de description/vote successifs, jusqu'à ce
qu'une faction gagne.

### 1. Révélation des rôles

Chaque joueur voit brièvement son mot en privé (ou la mention « Mr. White »
s'il n'a pas de mot). Ce rôle reste ensuite affiché en permanence dans un
badge compact pendant toute la manche : pas besoin de le mémoriser.

### 2. Description (Tour N)

Un ordre de passage est tiré au sort en début de manche. Chaque joueur actif
décrit son mot à son tour, avec un mot ou une courte phrase, **sans jamais
dire le mot lui-même**. Les joueurs déjà éliminés sont sautés. Mr. White doit
improviser sans aucun indice.

### 3. Vote

Une fois que tous les joueurs actifs ont décrit leur mot, le vote a lieu :
chaque joueur actif désigne simultanément un suspect. La résolution est
100 % automatique dès que tout le monde a voté.

- **Égalité** (pas de majorité stricte) : personne n'est éliminé. Un
  nouveau tour de description démarre directement (Tour N+1) — pas de
  sous-phase de bris d'égalité.
- **Majorité claire** : le joueur désigné est éliminé.
  - Si l'éliminé est **Mr. White**, il a une chance unique de deviner le
    mot des civils.
    - **Bonne réponse** → victoire immédiate des Infiltrés (Undercover +
      Mr. White).
    - **Mauvaise réponse** → la partie vérifie la condition de victoire
      normale (voir ci-dessous).
  - Sinon, la partie vérifie directement la condition de victoire normale.

## Conditions de victoire

- **Les Civils gagnent** quand tous les Undercover et Mr. White (s'il est
  en jeu) ont été éliminés.
- **Les Infiltrés gagnent** dès que leur nombre cumulé de survivants
  (Undercover + Mr. White) est **supérieur ou égal** au nombre de Civils
  survivants — y compris si le dernier Infiltré restant est justement
  Mr. White, pas seulement les Undercover.

> **Victoire par parité** : si à un moment il ne reste qu'1 Civil et
> 1 Mr. White (ou 1 Undercover), les Infiltrés gagnent immédiatement. Pas
> besoin d'un nouveau tour de vote, qui de toute façon ne pourrait jamais
> éliminer personne entre 2 joueurs à égalité. C'est pour cette raison que
> la partie se termine parfois « brusquement », sans vote final.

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

## Exemple de partie

### Configuration

4 joueurs, 1 Undercover, Mr. White activé.

- **Mot des civils** : « Plage »
- **Mot des Undercover** : « Montagne »
- Joueur 1 : Civil (« Plage »)
- Joueur 2 : Undercover (« Montagne »)
- Joueur 3 : Civil (« Plage »)
- Joueur 4 : Mr. White (aucun mot)

### Tour 1 — Description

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
2 Civils contre 1 Infiltré → aucune faction n'a encore gagné, une nouvelle
manche de description/vote démarre entre les survivants.

Si, à un tour ultérieur, il ne restait plus qu'1 Civil et Mr. White, les
Infiltrés gagneraient immédiatement par parité, sans nouveau vote.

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
- Visez la parité : chaque Civil éliminé (par erreur de vote ou confusion)
  vous rapproche de la victoire par parité.

### Pour Mr. White

- Restez volontairement vague sans paraître suspect : misez sur des
  phrases qui pourraient s'appliquer à beaucoup de mots.
- Repérez le champ lexical qui revient chez plusieurs joueurs pour
  préparer une hypothèse sur le mot des civils, au cas où vous seriez
  démasqué.
- Si vous êtes éliminé, ne paniquez pas : votre tentative de deviner le
  mot des civils est une seconde chance de victoire immédiate.

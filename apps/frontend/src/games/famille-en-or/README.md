# Une famille en or

Jeu sans serveur, sur l'appareil de l'animateur (E13). Règles dans
`lib/logic.ts` (pures), état dans `store/gameStore.ts`, questions dans
`data/questions.ts`.

## Règles

Au réglage de la partie, deux règles : « Règle de l'émission » (par défaut) ou
« Chacun son tour ».

### Règle de l'émission

- Deux équipes aux noms modifiables, 1 à 20 manches (5 par défaut). Une question
  par manche, tirée au hasard, sans répétition dans une partie.
- L'animateur lit la question, le face-à-face se fait à l'oral, puis il désigne
  l'équipe qui prend la main.
- Bonne réponse : il la touche, ses points vont à la cagnotte. Réponse fausse :
  une faute.
- Toutes les réponses trouvées : l'équipe gagne la cagnotte.
- Trois fautes : l'autre équipe a une seule tentative de vol. Réponse au tableau :
  ses points s'ajoutent et elle prend toute la cagnotte. Sinon la première équipe
  garde la cagnotte.
- Fin de manche : les réponses restantes peuvent être révélées, sans points.
- « Annuler » remonte les actions de la manche en cours.
- « Fin de la partie » : la cagnotte d'une manche non terminée ne va à personne.

### Chacun son tour

- Même face-à-face à l'oral, puis l'animateur désigne l'équipe qui commence.
- Après chaque réponse, bonne ou fausse, la main passe à l'autre équipe.
- Les points d'une réponse vont à l'équipe qui l'a trouvée. Pas de cagnotte.
- Trois fautes : l'équipe ne joue plus de la manche, l'autre continue seule. Pas
  de vol.
- La manche finit quand tout est trouvé ou que les deux équipes sont sorties.
  Les points de la manche s'ajoutent alors aux scores.
- « Annuler » remonte les actions de la manche, fautes comprises.
- « Fin de la partie » : les points d'une manche non terminée ne sont pas comptés.

## Les deux vues

La vue animateur montre les réponses et leurs points. « Montrer le tableau »
affiche ce que les joueurs peuvent voir : les réponses masquées sont absentes de
la page, et la question n'apparaît qu'une fois la main donnée. Le même appareil
passe d'une vue à l'autre : le tourner vers les joueurs seulement en vue tableau.

## Questions

Deux origines : des questions écrites pour ce jeu (points inventés) et des
sujets issus d'un sondage de Kévin (points relevés tels quels). 5 à 8 réponses
par question, points décroissants ou égaux, 100 au plus au total.

## Limite

La partie est en mémoire : elle résiste à un téléphone verrouillé, pas à un
rechargement de la page.

## Tests

`e2e/famille-en-or-logique.spec.ts` (logique et données) et
`e2e/famille-en-or.spec.ts` (manche avec vol, résultats, tableau sans réponse
masquée), plus une manche « Chacun son tour ».

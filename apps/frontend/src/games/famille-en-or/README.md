# Une famille en or

Jeu sans serveur, sur l'appareil de l'animateur (E13). Règles dans
`lib/logic.ts` (pures), état dans `store/gameStore.ts`, questions dans
`data/questions.ts`.

## Règles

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

## Les deux vues

La vue animateur montre les réponses et leurs points. « Montrer le tableau »
affiche ce que les joueurs peuvent voir : les réponses masquées sont absentes de
la page, et la question n'apparaît qu'une fois la main donnée. Le même appareil
passe d'une vue à l'autre : le tourner vers les joueurs seulement en vue tableau.

## Questions

Écrites pour ce jeu. Les points sont inventés, ce n'est pas un sondage. 5 à 8
réponses par question, points strictement décroissants, 100 au plus au total.

## Limite

La partie est en mémoire : elle résiste à un téléphone verrouillé, pas à un
rechargement de la page.

## Tests

`e2e/famille-en-or-logique.spec.ts` (logique et données) et
`e2e/famille-en-or.spec.ts` (manche avec vol, résultats, tableau sans réponse
masquée).

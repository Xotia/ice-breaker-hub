# Time's Up

Jeu sans serveur, sur un seul téléphone passé de main en main (E9). État dans
`store/gameStore.ts` (zustand), règles dans `lib/logic.ts` (pures, sans React ni
horloge), cartes dans `data/cards.ts`.

## Règles implémentées

- 2 à 4 équipes (noms modifiables), tour de 20, 30, 45 ou 60 s (30 par défaut),
  10, 20, 30 ou 40 cartes (30 par défaut) tirées au hasard dans les 200 du paquet.
- 3 manches avec les mêmes cartes, remélangées à chaque manche : 1 description
  libre, 2 un seul mot, 3 mime. La règle s'affiche avant chaque manche.
- Chaque tour commence par « passe le téléphone à l'équipe X » (cartes
  masquées). « Trouvé » : +1 pour l'équipe, la carte sort de la pile.
  « Passer » : la carte retourne au fond de la pile.
- Pile vide avant la fin du temps : la manche se termine. Le temps restant
  d'un tour interrompu n'est pas reporté (choix de simplicité) : la manche
  suivante commence par un tour complet de l'équipe suivante.
- Les équipes jouent à tour de rôle ; la rotation continue d'une manche à l'autre.
- Fin du temps : bip et vibration si le navigateur les autorise (`lib/signal.ts`),
  sans jamais bloquer le jeu.
- Score cumulé sur les 3 manches ; égalité signalée.

## Tests

- `e2e/times-up-logique.spec.ts` : logique pure et paquet (200 cartes uniques,
  non vides). Le frontend n'a pas de lanceur unitaire : Playwright, sans navigateur.
- `e2e/times-up.spec.ts` : partie courte, horloge pilotée par `page.clock`.

## Cartes

Partagées avec Qui suis-je ?, qui utilise les catégories. À relire par Kévin (étape 5 de `PLAN.md`). Une carte est une simple chaîne dans
`data/cards.ts` ; garder 200 cartes sans doublon (le test le vérifie).

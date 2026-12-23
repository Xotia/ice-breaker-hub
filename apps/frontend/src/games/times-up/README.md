# Time's Up

Jeu sans serveur, sur un seul téléphone passé de main en main (E9). État dans
`store/gameStore.ts` (zustand), règles dans `lib/logic.ts` (pures, sans React ni
horloge), cartes dans `data/cards.ts`.

## Règles implémentées

- 2 à 4 équipes (noms modifiables), tour de 20, 30, 45 ou 60 s (30 par défaut).
  Pas de nombre de cartes à choisir.
- 3 manches : 1 description libre, 2 un seul mot, 3 mime. La règle s'affiche
  avant chaque manche.
- Chaque tour commence par « passe le téléphone à l'équipe X » (cartes
  masquées). « Trouvé » : +1 pour l'équipe, la carte sort de la pile.
  « Passer » : la carte retourne au fond de la pile. Une carte affichée mais non
  trouvée à la fin du temps y retourne aussi.
- Manche 1 : la pile est le paquet entier, mélangé. Quand chaque équipe a joué un
  tour, les joueurs choisissent « Refaire un tour » (un tour de plus par équipe)
  ou « Passer à la manche 2 », avec le nombre de cartes trouvées sous les yeux.
  Aucune carte trouvée : seul « Refaire un tour » est proposé. Paquet entier
  trouvé : la manche se termine.
- Manches 2 et 3 : les seules cartes trouvées en manche 1, remélangées, jusqu'à
  la dernière ; le nombre restant est affiché. C'est un écart assumé avec le jeu
  de société, où le paquet est fixé au départ.
- Pile vide avant la fin du temps : la manche se termine. Le temps restant
  d'un tour interrompu n'est pas reporté (choix de simplicité) : la manche
  suivante commence par un tour complet de l'équipe suivante.
- Les équipes jouent à tour de rôle ; la rotation continue d'une manche à l'autre.
- Sons de Qui suis-je ? (`src/lib/chrono.ts`) : un tic par seconde, plus aigu
  dans les 10 dernières, ding et vibration seulement si le temps est écoulé.
  `unlockAudio()` est appelé au clic « Prêt, lancer le tour » (exigé par iOS).
- Score cumulé sur les 3 manches ; égalité signalée.

## Tests

- `e2e/times-up-logique.spec.ts` : logique pure et paquet (200 cartes uniques,
  non vides). Le frontend n'a pas de lanceur unitaire : Playwright, sans navigateur.
- `e2e/times-up.spec.ts` : partie courte, horloge pilotée par `page.clock`, sons
  vérifiés avec un faux `AudioContext` (`e2e/sons.ts`).

## Cartes

Partagées avec Qui suis-je ?, qui utilise les catégories. À relire par Kévin (étape 5 de `PLAN.md`). Une carte est une simple chaîne dans
`data/cards.ts` ; garder 200 cartes sans doublon (le test le vérifie).

# Qui suis-je ?

Jeu sans serveur, sur un seul téléphone posé devant le joueur qui devine, écran
tourné vers les autres (E11). État dans
`store/gameStore.ts`, règles dans `lib/logic.ts` (pures), cartes, mélange,
et minuteur repris de `../times-up/`. Les sons du chrono sont partagés avec
Time's Up (`src/lib/chrono.ts`).

## Règles

- 2 à 8 joueurs, 1 à 3 tours chacun (1 par défaut), tour de 30, 60 ou 90 s
  (60 par défaut). Le joueur qui devine marque 1 point par mot trouvé.
- Catégories cochées par l'hôte ; par défaut « personnes » et « personnages »
  (97 cartes).
- « Je suis prêt », puis décompte de 3 s, puis le tour. Les autres joueurs
  appuient sur « Trouvé » ou « Passé ».
- Une carte affichée ne revient jamais dans la partie, même passée.
- Paquet épuisé : le tour s'arrête et la partie se termine après son
  récapitulatif, même s'il restait des tours. Les résultats l'indiquent ; les
  joueurs n'ont alors pas tous eu le même nombre de tours.
- Scores finaux, égalité signalée.

## Choix

- Les échéances sont dans l'état de la partie et le temps restant est déduit de
  l'horloge : il reste juste après un téléphone verrouillé.
- Son du chrono : WebAudio synthétisé, sans fichier, un seul `AudioContext`.
  `unlockAudio()` est appelé dans le clic « Je suis prêt » (iOS exige un geste).
  Un tic à chaque seconde du tour, plus aigu et plus fort dans les 10 dernières ;
  un seul tic après un verrouillage, pas de rafale. Ding de fin (avec vibration)
  seulement si le temps est écoulé, pas pour un paquet épuisé. Toute erreur
  audio est ignorée. Sur iPhone en mode silencieux, le son peut être coupé.
- En portrait, une invitation à tourner s'affiche sans rien bloquer.
- Aucune API réservée à https : pas de wake lock ni de verrou d'orientation.
- Comme Time's Up, la partie est en mémoire : recharger la page la perd.

## Tests

`e2e/qui-suis-je-logique.spec.ts` (logique pure) et `e2e/qui-suis-je.spec.ts`
(paysage, horloge pilotée par `page.clock`, son vérifié avec un faux
`AudioContext`).

# Blind Test — règles du jeu

Blind Test se joue avec **un animateur et 2 joueurs au moins, 10 personnes au
plus** (animateur compris), chacun sur son téléphone, dans la même pièce.
L'énoncé (E12 : « buzzer et scores dans l'appli, musique lancée par l'animateur
depuis son propre lecteur ») ne fixe pas le détail : les choix ci-dessous sont
des choix de conception, à confirmer ou changer.

## L'animateur

- Celui qui crée la partie en est l'animateur. Il **ne buzze pas** et **n'est
  pas dans le classement**.
- **L'appli ne joue aucune musique et n'affiche aucun titre.** L'animateur
  lance chaque extrait depuis son propre lecteur (autre appli, enceinte, etc.)
  et connaît lui-même la réponse. L'écran le rappelle.
- Il juge les réponses, données à voix haute.

## Déroulé d'un extrait

Une manche est un extrait. Nombre d'extraits libre.

1. **Lancement.** L'animateur lance l'extrait dans son lecteur. Les buzzers sont
   **fermés** (le joueur voit « Fermé »).
2. **Ouverture.** L'animateur appuie sur « Ouvrir les buzzers » : les buzzers
   passent à « Buzzer ».
3. **Premier buzz.** Le premier buzz **reçu par le serveur** gagne et verrouille
   les autres. Tout le monde voit qui a buzzé (« À vous » pour lui, « Pris par X »
   pour les autres, « X a buzzé » pour l'animateur).
4. **Jugement**, au choix de l'animateur :
   - « Bonne réponse » : +1 pour ce joueur, l'extrait est terminé ;
   - « Mauvaise réponse » : ce joueur est **bloqué** pour cet extrait (« Bloqué »)
     et les buzzers rouvrent pour les autres. Si tous les joueurs sont bloqués,
     l'extrait se termine sans point.
5. **« Passer l'extrait »** termine l'extrait sans point, à n'importe quel
   moment (buzzers fermés, ouverts, ou pris par un joueur).
6. **« Extrait suivant »** repart de l'étape 1 : les blocages sont remis à zéro.

## Fin de partie et classement

- L'animateur (ou l'hôte) met « Fin de la partie » quand il veut.
- Le classement final montre les joueurs, du plus haut au plus bas, avec les
  **égalités** : 1 point, 1 point, 0 point donnent les rangs 1, 1, 3. Un joueur
  parti qui avait des points y reste.
- Fin automatique sous **3 personnes** (animateur compris), comme dans les
  autres jeux.

## Premier buzz et atomicité

Le serveur décide, dans l'ordre où il reçoit les buzz. Tous les messages d'une
partie passent par la file de la session (`SessionSerializer`) : un message est
traité entièrement (lecture de l'extrait, contrôle, écriture) avant le suivant.
Il n'y a donc aucune fenêtre entre le contrôle « les buzzers sont ouverts » et la
prise du buzzer : deux buzz presque simultanés n'ont qu'un gagnant.

Chaque buzz et chaque décision de l'animateur porte le **numéro de l'extrait**.
Sont ignorés, sans erreur : un buzz tardif (déjà pris), double, d'un joueur
bloqué, de l'animateur, buzzers fermés, ou d'un extrait précédent ; une décision
de l'animateur sur un extrait ou une phase périmés (double clic sur « Bonne
réponse », par exemple : un seul point). Une décision d'un autre que
l'animateur est refusée avec un message.

## Animateur et hôte : deux rôles

L'hôte (celui qui garde la main de la partie, voir la décision 0002) et
l'animateur sont d'abord la même personne, mais restent **distincts** :

- **Coupure de l'animateur** (il quitte l'appli pour son lecteur de musique) :
  il reste animateur, même si sa coupure dépasse 60 s et que la main d'hôte passe
  à un autre. À son retour, il retrouve ses commandes sans rien faire.
- **L'animateur est déconnecté** : l'hôte voit un bouton « Devenir animateur ».
  L'hôte devient animateur et sort du classement ; l'ancien animateur, à son
  retour, est un joueur (0 point). Le bouton est refusé si l'animateur est
  connecté. Si le nouvel animateur avait la main sur un extrait, elle est perdue
  et les buzzers rouvrent.
- **L'animateur quitte définitivement** : l'hôte en place devient animateur et
  sort du classement.
- **Fin de partie** : l'hôte et l'animateur peuvent la demander.

## Départs et coupures des joueurs

- **Un joueur qui a la main quitte la partie** : les buzzers rouvrent pour les
  autres ; si plus personne ne peut buzzer, l'extrait se termine sans point.
- **Un joueur qui a la main est seulement déconnecté** : il garde la main ;
  l'animateur peut refuser (« Mauvaise réponse ») ou passer l'extrait.
- Un téléphone coupé ou verrouillé retrouve son extrait en revenant : sa main,
  son blocage, ses commandes d'animateur.
- « Fin de la partie » et « Quitter la partie » fonctionnent comme dans les
  autres jeux (décision 0002).

## Le buzzer (accessibilité, R8)

- Très grand (au moins 240 px de haut, toute la largeur), il réagit dès le
  premier contact (`pointerdown`) et s'utilise au clavier (Entrée, Espace).
  Contact et clic ne font qu'un seul envoi. Vibration courte si le téléphone la
  permet (facultatif).
- Six états, lisibles sans la couleur : **Fermé**, **Buzzer** (ouvert), **À vous**,
  **Pris par X**, **Bloqué**, **Terminé**. Chacun a son texte et son style de
  bordure.
- Contrastes de texte au niveau AA (au moins 4,5:1) sur ces écrans ; boutons de
  44 px de haut au moins ; mise en page vérifiée à 375 px de large. Le bouton
  principal de ce jeu est un rouge plus foncé que celui des autres jeux, dont
  le blanc sur `#e63946` (4,2:1) sera corrigé à l'étape 10.

## Où est le code

- Types et événements : `shared-blind-test/src/`
- Règles pures (buzz, jugement, blocage, classement, réconciliation après un
  départ) : `apps/backend/src/games/blind-test/game/blind-test-game.logic.ts`
- Service (persistance, rôles) : `blind-test-game.service.ts` ; gateway
  `blind-test.gateway.ts` (namespace `/blind-test`)
- Écrans : `apps/frontend/src/games/blind-test/`
- Tests : `blind-test-game.logic.spec.ts`, `blind-test-game.service.spec.ts`,
  `e2e/blind-test.spec.ts`

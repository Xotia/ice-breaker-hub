# Plan de tests manuels avant le 31 décembre

Ce que les tests automatiques ne couvrent pas (R13). Cocher au fur et à mesure,
noter le défaut sous la ligne. La partie 1 bloque la soirée : la faire en
premier.

## 1. Bloquant

### Mise en place sur le NAS

- [ ] Récupérer sur le NAS la version à tester, puis
      `git pull && sudo docker compose up -d --build` : l'image se construit
      (jamais essayé depuis l'ajout de When I Dream).
- [ ] `http://<adresse du NAS>:3080/health` répond depuis un téléphone sur le
      Wi-Fi de la maison.
- [ ] L'accueil montre neuf jeux, sans Faux-Culte.
- [ ] Un invité rejoint par le QR code, sur Android et sur iPhone.

### Secours sur le PC (voir `README.md`)

- [ ] Node.js 22 ou 24 installé, `npm ci` et `npm run build` réussis sur le PC.
- [ ] `npm start`, pare-feu autorisé, un téléphone ouvre
      `http://<adresse du PC>:3000`.
- [ ] Une partie en réseau (par exemple Spyfall) avec au moins 3 joueurs.

### Contenu à relire

- [ ] Les 200 cartes de Time's Up, qui servent aussi à Qui suis-je ?
      (`apps/frontend/src/games/times-up/data/cards.ts`).
- [ ] Les 80 thèmes de Rank King
      (`apps/backend/src/games/rank-king/data/rank-king-themes.ts`).
- [ ] Les 20 questions d'Une famille en or, leurs réponses et l'ordre des
      points (`apps/frontend/src/games/famille-en-or/data/questions.ts`).

### Verrouillages (E3)

Verrouiller au moins 2 minutes, rallumer, sans recharger la page.

- [ ] Un jeu parmi Spyfall, Undercover et Rank King : la partie reprend.
- [ ] Blind Test : un joueur pendant un extrait.
- [ ] When I Dream : un téléphone pendant la nuit.
- [ ] Qui suis-je ? : en plein tour, le temps restant est juste.
- [ ] Une famille en or : l'appareil en cours de manche.

## 2. Une partie par jeu, sur de vrais téléphones

Partir de l'accueil, aller jusqu'aux résultats, revenir à l'accueil.

### Spyfall

- [ ] Une manche complète, puis « Fin de la partie ».

### Undercover

- [ ] Une manche à l'oral, avec un vote et une élimination.

### Tout Pile

- [ ] Deux questions, une par équipe, sur un seul appareil.

### Time's Up

- [ ] Les trois manches, le téléphone passé de main en main.
- [ ] Signal de fin de tour audible.

### Qui suis-je ?

- [ ] Mot lisible à 2 mètres, dont « Le Fabuleux Destin d'Amélie Poulain »
      (catégorie Films et séries).
- [ ] Téléphone sur le front : ni le front ni les cheveux ne touchent « Passé »
      ou « Trouvé », et les autres atteignent bien ces zones.
- [ ] Rotation automatique activée, puis désactivée.
- [ ] Sur un iPhone, avec et sans mode silencieux : tic chaque seconde, tic plus
      aigu dans les 10 dernières, ding de fin. Pas de vibration sur iPhone ; en
      silencieux le son peut être coupé.

### Rank King (4 joueurs au moins)

- [ ] Une partie : le Roi classe, les autres votent, scores.

### Blind Test (un animateur et 2 joueurs au moins)

- [ ] Préparer la playlist sur le lecteur de l'animateur.
- [ ] Le buzzer répond au premier contact du doigt, sans retard ; un contact ne
      compte qu'une fois.
- [ ] Deux joueurs appuient ensemble : un seul est pris, l'autre voit « Pris
      par … ».
- [ ] L'animateur passe sur son lecteur de musique plus d'une minute, revient et
      retrouve ses commandes.
- [ ] Buzzer lisible à 1 mètre en plein jour ; vibration sur Android.

### Une famille en or

- [ ] Une manche à deux équipes, avec trois fautes et un vol.
- [ ] Passer de la vue animateur au tableau sans rien dévoiler.
- [ ] Tableau lisible à la distance des joueurs, sur l'appareil prévu.

### When I Dream (4 joueurs au moins)

- [ ] Une partie depuis l'accueil jusqu'aux scores, avec un téléphone verrouillé
      puis rallumé.
- [ ] Le bouton « ← Retour aux jeux » ramène à l'accueil.

## 3. Coup d'œil après les corrections d'accessibilité

- [ ] Le rouge plus foncé des boutons, un bouton désactivé qui se distingue
      bien, les couleurs d'équipe de Tout Pile, les boutons violets de When I
      Dream.
- [ ] When I Dream : on peut maintenant zoomer avec deux doigts ; vérifier que
      cela ne gêne pas en jeu.

## 4. Gel

- [ ] Défauts bloquants corrigés et vérifiés.
- [ ] Ensuite, plus que des corrections bloquantes.

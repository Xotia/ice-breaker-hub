# Plan de tests manuels avant le 31 décembre

Ce que les tests automatiques ne couvrent pas (R13). Chaque test a un numéro :
cocher s'il passe, sinon noter dessous le numéro, le téléphone, le navigateur et
ce qui s'affiche (une capture aide beaucoup).

**Priorités** : 🔴 bloque la soirée ; 🟠 important ; ⚪ si le temps le permet.

**Matériel** : au moins un iPhone (Safari) et un Android (Chrome), sur le Wi-Fi
de la maison.

**Jouer à plusieurs quand on est peu** : l'identité d'un joueur est gardée par
le navigateur. Une fenêtre normale et une fenêtre privée font deux joueurs sur
le même appareil ; un autre navigateur en ajoute un. Deux onglets de la même
fenêtre ne font qu'un seul joueur.

## Priorité avant le 24 : jouer à distance

Un téléphone en 4G (Wi-Fi coupé), après les étapes de `README.md`, « Jouer à
distance ». Tout le monde passe par le lien public.

- [x] G1 🔴 En 4G, l'adresse sans `#cle=` n'ouvre qu'un message ; le lien
      complet, envoyé par WhatsApp ou SMS, ouvre l'accueil, sur iPhone et
      Android. Validé le 2026-12-23.
- [ ] G9 🔴 Après redéploiement : un téléphone qui n'a jamais ouvert le lien
      d'accès (ou navigation privée), en 4G, scanne le QR code d'une partie : il
      arrive dans la salle avec le code rempli. Un jeu du hub et When I Dream.
      Même essai avec le lien envoyé par WhatsApp.
- [ ] G2 🔴 Spyfall : un joueur en 4G et deux sur le Wi-Fi, de l'invitation aux
      résultats.
- [ ] G3 🔴 When I Dream : même répartition, jusqu'aux scores.
- [x] G4 🔴 En 4G, téléphone verrouillé 2 minutes : retour dans la partie sans
      recharger.
- [x] G5 🔴 Jellyfin et Aimant répondent toujours, avant et après la publication.
- [ ] G6 🟠 Après le retrait du port 10000, le lien ne répond plus.
- [ ] G7 ⚪ Un appareil qui utilisait une ancienne appli sur le port 10000 voit
      bien Ice-Breaker (sinon, effacer les données du site).
- [ ] G8 ⚪ Redémarrer le NAS : le lien refonctionne.

## A. Seul, avec un iPhone et un Android

### Mise en place

- [ ] A1 🔴 L'image se construit et `/health` affiche `{"status":"ok"}` depuis
      un téléphone (commandes dans `README.md`, « Déploiement »).
- [x] A2 🔴 L'accueil montre neuf jeux, sans Faux-Culte, sur les deux téléphones.
      Chaque carte ouvre son jeu, « ← Retour aux jeux » ramène à l'accueil.
- [x] A3 🔴 QR code : créer une partie de Spyfall sur un téléphone, la rejoindre
      avec l'appareil photo de l'autre. Le code est déjà rempli. Refaire en
      inversant les téléphones.
- [ ] A4 🟠 « Copier » le code, puis partager le lien par SMS ou WhatsApp : le
      lien ouvre la bonne partie.
- [ ] A5 🟠 Code inexistant : un message clair, pas d'écran bloqué.
- [ ] A6 🟠 Données mobiles activées en plus du Wi-Fi : l'appli reste joignable.
- [ ] A7 ⚪ Redémarrer le NAS : l'appli revient toute seule.

### Tout Pile

- [x] A8 🟠 Deux questions, une par équipe : une « exacte », une « à 5 % près »,
      et la marge est affichée. Les scores sont justes.
- [x] A24 🟠 Tout Pile, en pleine question : la porte en haut à droite demande
      confirmation. « Non » garde la question, « Oui » ramène à l'accueil du jeu.
- [ ] A9 ⚪ Noms et couleurs d'équipe modifiés : bien lisibles pendant la partie.

### Time's Up

- [x] A10 🟠 Partie courte (2 équipes, 20 s) : manche 1, puis, quand chaque équipe a
      joué, « Refaire un tour » et « Passer à la manche 2 » avec le nombre de cartes
      trouvées. Manches 2 et 3 : ces seules cartes, nombre restant affiché, total
      juste. Sans aucune carte trouvée, seul « Refaire un tour » est proposé.
- [ ] A11 🟠 Sons, sur iPhone et Android : tic chaque seconde, plus aigu dans les
      10 dernières, ding et vibration (Android) au temps écoulé, audibles dans une
      pièce bruyante. Aucun ding quand la dernière carte est trouvée.
- [ ] A12 🟠 « Passer », ou temps écoulé avec une carte à l'écran : elle ne revient
      pas tout de suite, mais reste en jeu (sauf s'il n'en reste qu'une).
- [ ] A13 ⚪ Verrouiller 10 s en plein tour : le temps a continué de passer.
- [x] A25 🟠 Time's Up, en plein tour : la porte ne gêne pas « Trouvé » et
      « Passer ». « Non » : le chrono a continué. « Oui » : accueil du jeu, plus
      aucun tic ni ding.

### Une famille en or

- [ ] A14 🟠 « Règle de l'émission » (choisie par défaut), une manche avec toutes les
      réponses trouvées : la cagnotte va à l'équipe.
- [x] A15 🟠 Trois fautes puis vol réussi ; une autre manche avec vol raté.
- [x] A16 🟠 « Chacun son tour » : la main change après chaque réponse, les fautes
      de chaque équipe se lisent sur les deux vues, une équipe à 3 fautes ne joue
      plus, pas de vol, les points s'ajoutent en fin de manche. « Annuler » après
      une erreur de l'animateur, dans les deux règles.
- [x] A26 🟠 Une famille en or : la porte dans la vue animateur et, discrète, sur
      le tableau. La question posée ne dévoile rien. « Non » garde la manche, « Oui »
      ramène à l'accueil du jeu.
- [x] A17 🔴 Tableau, sur l'appareil prévu pour la soirée : lisible à la distance
      des joueurs, aucune réponse masquée visible.

### Secours sur le PC (voir `README.md`)

- [ ] A18 🔴 Node.js 22 ou 24 installé, `npm ci` et `npm run build` réussis.
- [ ] A19 🔴 `npm start`, pare-feu autorisé, un téléphone ouvre
      `http://<adresse du PC>:3000` et rejoint une partie par le QR code.
- [ ] A20 ⚪ Le même lancement avec la box coupée d'Internet mais le Wi-Fi actif.

### Contenu à relire

- [ ] A21 🟠 Les 241 cartes de Time's Up, qui servent aussi à Qui suis-je ?
      (`apps/frontend/src/games/times-up/data/cards.ts`).
- [ ] A22 🟠 Les 80 thèmes de Rank King : drôles, et sans risque de blesser
      quelqu'un (`apps/backend/src/games/rank-king/data/rank-king-themes.ts`).
- [ ] A23 🟠 Les 20 questions d'Une famille en or, leurs réponses et l'ordre des
      points (`apps/frontend/src/games/famille-en-or/data/questions.ts`).

### Devine tête, seul

- [ ] A27 🔴 Sur le Wi-Fi (`http`), iPhone et Android : la salle d'attente prévient
      que le téléphone peut se mettre en veille. Par le lien public (`https`),
      aucun avertissement et l'écran reste allumé 3 minutes sans y toucher.
- [ ] A28 🟠 Relire les noms de
      `apps/backend/src/games/devine-tete/data/devine-tete-names.ts` : connus de
      vos invités, aucun déplacé.

## B. À deux ou trois personnes

### Qui suis-je ?

- [x] B1 🔴 Mot lisible à 2 mètres, dont « Le Fabuleux Destin d'Amélie Poulain »
      (catégorie Films et séries).
- [ ] B2 🔴 Téléphone posé devant le joueur, écran vers les autres : ils lisent le
      mot et atteignent « Passé » et « Trouvé » sans que le joueur voie l'écran.
- [x] B3 🟠 Android : tic chaque seconde, plus aigu dans les 10 dernières, ding
      et vibration à la fin.
- [ ] B4 🟠 iPhone, son activé : mêmes sons, sans vibration.
- [x] B5 🟠 iPhone en mode silencieux : le jeu marche ; noter si le son est
      coupé.
- [ ] B6 🟠 Tour de 90 s sans toucher l'écran : noter s'il s'éteint. Si oui,
      allonger la mise en veille du téléphone pour la soirée.
- [ ] B7 🟠 Rotation automatique activée, puis désactivée.
- [ ] B8 🟠 Verrouiller en plein tour puis rallumer : le temps restant est juste
      et le tour continue.

- [x] B18 🟠 Qui suis-je ? : la porte est là entre les tours, absente pendant le
      décompte et le tour. « Non » reste, « Oui » ramène à l'accueil du jeu.

### Blind Test (un animateur et 2 joueurs)

- [x] B9 🔴 Le buzzer répond au premier contact du doigt, sans retard ; un
      contact ne compte qu'une fois.
- [x] B10 🔴 Deux joueurs appuient ensemble, dix fois de suite : toujours un seul
      pris, l'autre voit « Pris par … ». Noter si le même téléphone gagne
      toujours.
- [x] B11 🔴 L'animateur passe sur son lecteur de musique plus d'une minute,
      revient et retrouve ses commandes. La musique continue pendant qu'il est
      dans l'appli.
- [ ] B12 🟠 « Mauvaise réponse » : ce joueur est « Bloqué », l'autre peut
      buzzer. Tous bloqués : l'extrait se termine sans point.
- [ ] B13 🟠 « Passer l'extrait », puis « Extrait suivant » : les blocages sont
      levés.
- [ ] B14 🟠 Buzzer lisible à 1 mètre, pièce éclairée puis sombre ; vibration sur
      Android.
- [ ] B15 🟠 Buzzer martelé : ni zoom, ni sélection de texte, ni défilement.

### Spyfall (3 joueurs)

- [ ] B16 🟠 Chrono réglé sur 3 minutes, une discussion en entier : le vote
      s'ouvre sur tous les téléphones, y compris un écran éteint entre-temps, dont
      le chrono est juste au rallumage. Seul le téléphone de l'hôte sonne (tic,
      plus aigu dans les 10 dernières secondes, ding à la fin) ; « Passer au vote »
      coupe le son sans ding.
      Puis une partie sans chrono : « Passer au vote » ouvre le vote.
- [ ] B17 🟠 Deux manches de suite, puis « Fin de la partie » : les points
      s'additionnent, les ex æquo ont le même rang.

## C. À quatre ou plus, de préférence à huit

### Undercover (5 joueurs ou plus, Mr. White activé)

- [x] C1 🔴 Une manche à l'oral, du premier indice aux résultats, avec au moins
      deux éliminations : après la première, mêmes mots et mêmes rôles.
      (24/12, à revoir) La carte avec le rôle et le mot est grande, centrée, identique
      de loin pour les trois rôles ; elle reste en haut pendant les indices et le vote.
- [ ] C2 🟠 Vote à égalité : personne n'est éliminé, un nouveau tour commence.
- [x] C3 🟠 Mr. White éliminé propose un mot. Tous voient « Mr. White a proposé
      « MOT » » avec le verdict, au tour suivant et dans les résultats, même
      après un rechargement. S'il se trompe, la manche continue sans montrer le
      mot des civils ; s'il trouve (accents facultatifs), les infiltrés gagnent.
- [ ] C4 🟠 L'hôte éliminé garde « Passer au vote », et la manche continue tant
      qu'il reste un infiltré et au moins deux civils.
- [ ] C5 🟠 Le message d'élimination se remarque (il disparaît en 6 s et s'affiche
      en haut de page) et sa croix se touche facilement.

### Spyfall (4 joueurs ou plus)

- [ ] C14 🔴 « Jusqu'à trouver l'imposteur » (choisie par défaut) : faire accuser
      un innocent. Tous lisent « X était innocent. La discussion reprend. », lieu
      et rôles ne changent pas, l'éliminé garde sa carte et ne vote plus, même
      après un rechargement. Puis accuser l'imposteur : il devine le lieu.
      Ensuite, une manche où il reste seul avec un innocent : il gagne. Enfin,
      « Une seule accusation » : le premier vote termine la manche.

### Rank King (4 joueurs ou plus)

- [ ] C6 🔴 Deux manches au moins, sans chrono (réglage par défaut) : le Roi classe
      avec ▲ et ▼, les autres votent. Le Roi a +1 par joueur qui trouve, chaque
      joueur qui trouve a +2. Le vote se ferme quand tous ont voté. Une autre fois,
      un joueur ne vote pas : l'hôte touche « Clore le vote » et confirme.
- [ ] C7 🟠 Chrono du vote réglé sur 45 secondes (visible de tous en salle
      d'attente). Changer son vote, puis laisser finir le temps sans que tous
      votent. Seul le téléphone de l'hôte sonne, avec un ding à la fin ; aucun
      ding si tous ont voté avant.
- [ ] C8 🟠 Classer 7 joueurs reste facile sur le plus petit téléphone.

### When I Dream (4 joueurs ou plus)

- [x] C9 🔴 (validé le 2026-12-24) Une partie à 4 ou plus, depuis l'accueil jusqu'aux scores, nuit de
      2 minutes complète. Le premier Rêveur est tiré au sort : en relançant ou avec
      « Rejouer », ce n'est pas toujours l'hôte. Un seul téléphone a les trois boutons, celui du joueur
      qui suit le Rêveur, et il les garde sur tous les mots ; les autres voient son
      nom. À la manche suivante, c'est un autre. « Passer le mot » change bien de
      mot. Un double appui nerveux ne juge qu'un mot, sans gêner le rythme.
      Aux scores, deux appuis rapides sur « Manche suivante » ne sautent aucun Rêveur.
      Sur les autres téléphones d'esprits et celui de l'arbitre, chaque mot jugé
      apparaît avec « Trouvé », « Mauvaise réponse » ou « Passé », le dernier en
      grand, sans déplacer les boutons. Rien chez le Rêveur avant les scores, où
      il voit la liste. À la manche suivante, elle est vide.
      Au temps écoulé, le mot resté affiché sans être jugé n'est compté nulle
      part : le total des deux compteurs (« Côté Fée » + « Côté Croquemitaine »,
      repris dans les scores) égale le nombre de mots de la liste « Mots jugés ».
- [ ] C10 🟠 Le rêveur a les yeux fermés : personne n'a besoin de son téléphone
      pour continuer. Pendant son récit, il ne voit aucun mot ; l'arbitre de la nuit
      coche, les autres voient les coches. La liste apparaît chez lui avec les scores.
- [ ] C11 🟠 Zoomer avec deux doigts est possible, mais ne gêne pas en jeu.
- [ ] C12 🟠 La petite porte en haut : « Non » reste dans la partie, « Oui » la
      quitte. Verrouiller le téléphone de l'arbitre en pleine nuit : le suivant
      prend les boutons et les garde jusqu'à la fin de la manche, même au retour
      du premier. Faire partir l'arbitre, puis le Rêveur en pleine nuit (manche annulée),
      puis l'hôte : la partie continue ou se termine, jamais bloquée. « ← Retour aux
      jeux » ramène ensuite à l'accueil.

- [ ] C15 🟠 Sons de la nuit : seul le téléphone de l'arbitre sonne (tic, plus
      aigu dans les 10 dernières secondes, ding au temps écoulé), aussi sur iPhone.
      Si l'arbitre part ou se coupe, le son suit son remplaçant. Aucun ding si le
      Rêveur quitte avant la fin.

### Blind Test à tous

- [ ] C13 🔴 Dix extraits avec la vraie playlist et la vraie enceinte. À la fin,
      un point par bonne réponse, animateur absent du classement.
- [ ] C16 🟠 When I Dream, salle d'attente : l'hôte choisit 1 min 30, les autres
      lisent « Durée de la nuit : 1 min 30 » ; le sablier démarre à 1:30, et
      « Rejouer » garde ce réglage.
- [ ] C17 🟠 When I Dream, fin de manche : sans défiler, la barre du bas montre
      « Manche suivante » chez l'hôte et « En attente de … » chez les autres ; sur
      iPhone, elle reste au-dessus de la barre d'accueil.

### Devine tête (3 joueurs ou plus, de préférence 8)

- [ ] C17 🔴 Une manche entière : le décompte de 5 s laisse le temps de poser le
      téléphone ; chaque nom se lit d'en face ; « J'ai trouvé » demande une
      confirmation ; le classement suit l'ordre d'arrivée, et les points (autant
      que de joueurs pour le premier) s'additionnent à la manche suivante.
- [ ] C18 🔴 En pleine manche, verrouiller un téléphone 30 s puis le rallumer, en
      recharger un autre : même nom. Un joueur quitte : la manche se finit sans lui.
- [ ] C19 🟠 L'hôte coche « On rejoue après un oui » : les autres le lisent en salle
      d'attente. « Terminer la manche » : qui n'a pas trouvé marque 0.

## D. Incidents, pendant les parties B et C

Verrouiller au moins 2 minutes, puis rallumer **sans recharger la page**.

- [ ] D1 🔴 Joueur verrouillé dans Spyfall, Undercover ou Rank King : il retrouve
      la manche en cours, sur iPhone et sur Android.
- [ ] D2 🔴 Joueur verrouillé pendant un extrait de Blind Test, puis il buzze.
- [ ] D3 🔴 Joueur verrouillé pendant la nuit de When I Dream. Si le retour
      échoue après 2 minutes, réessayer avec 30 s et noter la différence.
- [ ] D4 🟠 Une famille en or : l'appareil verrouillé en cours de manche.
- [ ] D5 🟠 Hôte verrouillé 30 s : il reste hôte. Plus de 60 s : un autre joueur
      devient hôte et en est averti.
- [ ] D6 🟠 Page rechargée en pleine manche (jeu en réseau) : même joueur, même
      rôle, mêmes points.
- [ ] D7 🟠 Wi-Fi coupé 30 s puis remis : la partie reprend seule.
- [ ] D8 🟠 Appel ou notification pendant une manche.
- [ ] D9 🟠 Navigateur fermé, puis lien rouvert : le joueur retrouve sa place.
- [x] D10 🟠 La petite porte en haut à droite, par un joueur puis par l'hôte
      (Spyfall, Undercover, Rank King ou Blind Test) : « Non » reste dans la partie ;
      « Oui » ramène à l'accueil du jeu, la partie continue avec les autres et la
      main passe.
- [ ] D11 🟠 « Fin de la partie » en pleine manche : tout le monde voit le
      classement, et la manche en cours ne rapporte rien.
- [ ] D12 🟠 Deux joueurs avec le même pseudo, un pseudo très long, un pseudo avec
      emoji : pas de confusion ni de débordement.
- [ ] D13 ⚪ Retour arrière du téléphone en pleine partie, puis retour au jeu.
- [ ] D14 ⚪ Deux parties en même temps (deux jeux différents) : aucun mélange.
- [ ] D15 ⚪ Économie d'énergie activée sur un téléphone.
- [ ] D17 🔴 Un téléphone à l'heure décalée (heure automatique désactivée, avancée
      de 5 minutes), dans Spyfall, Rank King (avec chrono) et When I Dream : il
      affiche le même chrono que les autres, à une seconde près, aussi après un
      rechargement. Écran éteint 20 s en plein chrono puis rallumé : toujours juste.
      Remettre l'heure automatique ensuite.
- [x] D16 🔴 Créer une partie de Spyfall, puis, sur un autre téléphone, ouvrir
      Undercover et y saisir ce code : on arrive dans la salle de Spyfall (le
      titre indique « 🕵️ Spyfall ») avec le même pseudo, et on suit la partie au
      lancement.

Limite connue, ne pas la noter comme défaut : dans Time's Up, Qui suis-je ? et
Une famille en or, **recharger la page perd la partie**.

## E. Coup d'œil général

- [ ] E1 🟠 Texte lisible dans la pièce de la soirée, lumière tamisée comprise.
- [ ] E2 🟠 Un bouton désactivé se distingue d'un bouton actif.
- [ ] E3 🟠 Quelqu'un qui ne connaît pas l'appli rejoint et joue sans aide.
- [ ] E4 ⚪ Taille de police du téléphone réglée au maximum : rien d'inutilisable.
- [ ] E5 🟠 Le « i » à côté du titre (accueil et salle d'attente) : les règles
      s'ouvrent, le texte défile, « Fermer » ou un appui à côté ferment, le pseudo
      en cours de saisie reste. Lancer la partie pendant qu'un joueur lit : il
      suit et la fenêtre disparaît.
- [ ] E6 🔴 Journal, après déploiement : jouer une manche, puis
      `sudo docker compose exec hub cat /journal/journal.log` : code de partie et
      manche présents, aucun pseudo, mot ni adresse IP. Redéployer : les lignes
      d'avant sont toujours là.

## F. Répétition et gel

- [ ] F1 🔴 Tous les 🔴 passent, défauts corrigés et retestés.
- [ ] F2 🟠 Répétition : trois jeux de suite sans revenir à l'ordinateur.
- [ ] F3 🔴 Ensuite, seulement des corrections bloquantes jusqu'au 31.
- [ ] F4 🔴 Ne pas redéployer pendant une partie : les parties en cours sont
      effacées.

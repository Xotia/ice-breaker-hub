// Textes des règles, ouverts par le bouton « i » (voir `GameTitle`). Un jeu
// ajouté à la plateforme ajoute son entrée ici. Ils décrivent le code : à
// relire quand une règle change. When I Dream, appli séparée, a les siens dans
// apps/when-i-dream/web/src/components/GameRules.tsx.

export interface GameRulesText {
  title: string;
  goal: string;
  setup: string;
  steps: string[];
  scoring: string[];
}

export const GAME_RULES = {
  spyfall: {
    title: "Spyfall",
    goal: "Démasquez l'imposteur, le seul à ne pas connaître le lieu. Si c'est vous, passez inaperçu.",
    setup: "Au moins 3 joueurs qui se parlent à voix haute, un téléphone chacun.",
    steps: [
      "Lisez votre carte en secret : les innocents voient le lieu et leur activité, l'imposteur sait seulement qu'il est l'imposteur.",
      "Posez-vous des questions à voix haute, sans jamais nommer le lieu.",
      "Quand l'hôte appuie sur « Passer au vote » (ou à la fin du chrono, s'il y en a un), chacun désigne un suspect.",
      "Règle « Jusqu'à trouver l'imposteur » (par défaut) : un innocent accusé est éliminé et ne vote plus, puis la discussion reprend. En cas d'égalité, personne ne sort.",
      "Règle « Une seule accusation » : le premier vote termine la manche.",
      "L'imposteur démasqué peut encore tenter de deviner le lieu.",
    ],
    scoring: [
      "Imposteur démasqué : 1 point à chaque innocent, même éliminé.",
      "Il devine ensuite le lieu : 1 point pour lui.",
      "Imposteur non démasqué : 1 point pour lui. Avec « Jusqu'à trouver l'imposteur », il gagne quand il ne reste que lui et un innocent ; avec « Une seule accusation », dès que le vote se trompe ou finit à égalité.",
      "Les points s'additionnent d'une manche à l'autre.",
    ],
  },
  undercover: {
    title: "Undercover",
    goal: "Grâce aux indices de chacun, repérez qui n'a pas le même mot que les autres.",
    setup: "Au moins 3 joueurs qui se parlent à voix haute, un téléphone chacun.",
    steps: [
      "L'hôte choisit le nombre d'Undercover et ajoute ou non un Mr. White (au moins un infiltré et deux Civils).",
      "Lisez votre rôle en secret : les Civils ont le même mot, les Undercover un mot proche, Mr. White n'a aucun mot.",
      "Dans l'ordre affiché, chacun donne à voix haute un indice (un mot ou une courte phrase), sans dire son mot.",
      "L'hôte appuie sur « Passer au vote » et chacun désigne un suspect.",
      "Le plus désigné est éliminé ; en cas d'égalité, personne ne sort. Puis nouveau tour d'indices avec les mêmes mots, tant qu'aucun camp n'a gagné.",
      "Mr. White éliminé par le vote a une seule chance de deviner le mot des Civils.",
    ],
    scoring: [
      "Les Civils gagnent quand tous les Undercover et Mr. White sont éliminés.",
      "Les infiltrés (Undercover et Mr. White) gagnent quand il ne reste qu'un Civil, ou si Mr. White trouve le mot.",
      "1 point à chaque joueur du camp gagnant, même éliminé. Les points s'additionnent d'une manche à l'autre.",
    ],
  },
  "rank-king": {
    title: "Rank King",
    goal: "Devinez le thème secret d'après le classement fait par le Roi.",
    setup: "De 4 à 10 joueurs dans la même pièce, un téléphone chacun.",
    steps: [
      "Un joueur est le Roi : lui seul voit un thème secret.",
      "Le Roi classe tous les autres joueurs selon ce thème, avec les boutons ▲ et ▼.",
      "Les autres voient le classement et choisissent le thème parmi 4 propositions. Le choix peut changer tant que le vote est ouvert.",
      "Le vote se ferme quand tous les joueurs connectés ont voté, ou quand l'hôte appuie sur « Clore le vote ». L'hôte peut aussi régler un chrono (de 30 à 120 secondes) avant de lancer.",
      "Le thème est révélé, puis un autre joueur devient Roi.",
    ],
    scoring: [
      "2 points pour chaque joueur qui a trouvé le thème.",
      "1 point au Roi pour chaque joueur qui a trouvé.",
      "Autant de manches que de joueurs, 6 au plus (l'hôte peut en choisir de 1 à 10). Le plus de points gagne.",
    ],
  },
  "blind-test": {
    title: "Blind Test",
    goal: "Reconnaissez les extraits musicaux et buzzez avant les autres.",
    setup: "Un animateur et 2 à 9 joueurs dans la même pièce, un téléphone chacun. La musique vient du lecteur de l'animateur : l'appli n'en joue aucune.",
    steps: [
      "Celui qui crée la partie est l'animateur : il ne buzze pas.",
      "Il lance un extrait, puis appuie sur « Ouvrir les buzzers ».",
      "Le premier qui buzze répond à voix haute.",
      "Bonne réponse : l'extrait est fini. Mauvaise réponse : ce joueur est bloqué pour cet extrait et les autres peuvent buzzer.",
      "Si personne ne trouve, l'animateur passe l'extrait.",
    ],
    scoring: [
      "1 point par bonne réponse.",
      "L'animateur met fin à la partie quand il veut : le plus de points gagne, égalité possible.",
    ],
  },
  "tout-pile": {
    title: "Tout Pile",
    goal: "Répondez par un nombre, ou devinez si la vraie réponse est au-dessus, en dessous ou pile sur le nombre de l'autre équipe.",
    setup: "2 équipes et un seul appareil, que l'on se passe.",
    steps: [
      "L'équipe qui répond lit la question et saisit un nombre.",
      "L'autre équipe choisit : « + Plus » (la vraie réponse est plus grande), « = Pile » ou « − Moins ».",
      "La vraie réponse s'affiche. « Pile » veut dire exacte, ou à 5 % près selon la question : c'est écrit dessous.",
      "À la question suivante, les rôles s'inversent.",
      "Arrêtez quand vous voulez avec « Terminer la partie ».",
    ],
    scoring: [
      "3 points à l'équipe qui répond si elle tombe pile.",
      "2 points à l'équipe qui devine si elle choisit le bon bouton.",
      "Le plus de points gagne.",
    ],
  },
  "times-up": {
    title: "Time's Up",
    goal: "Fais deviner le plus de cartes possible à ton équipe.",
    setup: "De 2 à 4 équipes et un seul téléphone, passé de main en main.",
    steps: [
      "Chacune son tour, une équipe prend le téléphone : un joueur fait deviner les autres avant la fin du temps (20 à 60 secondes).",
      "Carte trouvée : « Trouvé ». Sinon « Passer » : elle reviendra plus tard.",
      "Manche 1, description libre, sans dire un mot de la carte. Quand chaque équipe a joué, refaites un tour ou passez à la manche 2.",
      "Les cartes trouvées en manche 1 sont les seules rejouées ensuite.",
      "Manche 2 : un seul mot par carte. Manche 3 : mime, sans un son. Chacune finit quand toutes les cartes sont trouvées.",
    ],
    scoring: [
      "1 point par carte trouvée.",
      "On additionne les trois manches : le plus de points gagne, égalité possible.",
    ],
  },
  "qui-suis-je": {
    title: "Qui suis-je ?",
    goal: "Devine le plus de mots possible (des personnages, par défaut) grâce aux autres.",
    setup: "De 2 à 8 joueurs et un seul téléphone.",
    steps: [
      "Choisissez les joueurs, les tours (1 à 3 chacun), la durée (30, 60 ou 90 secondes) et les catégories.",
      "À ton tour, touche « Je suis prêt » et pose le téléphone devant toi, écran vers les autres. Ne le regarde plus.",
      "Après un décompte de 3 secondes, ils te font deviner le mot affiché.",
      "Ce sont eux qui touchent « Trouvé » ou « Passé ».",
      "À la fin du temps, c'est au joueur suivant.",
    ],
    scoring: [
      "1 point par mot trouvé, pour celui qui devine.",
      "Le plus de points gagne, égalité possible.",
      "Une carte vue ne revient pas : si le paquet se vide, la partie s'arrête.",
    ],
  },
  "famille-en-or": {
    title: "Une famille en or",
    goal: "Trouve les réponses cachées du tableau et marque plus de points que l'autre équipe.",
    setup: "2 équipes, un animateur et un seul appareil, qu'il garde.",
    steps: [
      "L'animateur lit la question. Après un face-à-face à l'oral, il donne la main à une équipe.",
      "Il touche la réponse donnée si elle est au tableau, sinon il compte une faute.",
      "Règle de l'émission (par défaut) : l'équipe garde la main et remplit la cagnotte. Après 3 fautes, l'autre équipe a une seule tentative pour la voler.",
      "Chacun son tour : la main change après chaque réponse. Après 3 fautes, une équipe ne joue plus de la manche. Pas de vol.",
      "Pour montrer le tableau aux joueurs, touche « Montrer le tableau » avant de tourner l'appareil.",
    ],
    scoring: [
      "Règle de l'émission : la cagnotte va à l'équipe qui complète le tableau ou réussit le vol. Vol raté : elle reste à la première équipe.",
      "Chacun son tour : chaque équipe marque les points de ses réponses.",
      "Après la dernière manche (5 par défaut, de 1 à 20), le plus de points gagne, égalité possible.",
    ],
  },
  "devine-tete": {
    title: "Devine tête",
    goal: "Devinez le nom affiché sur votre propre téléphone, que les autres voient et pas vous.",
    setup: "Au moins 2 joueurs dans la même pièce, un téléphone chacun.",
    steps: [
      "L'hôte choisit les catégories : personnes célèbres, personnages de fiction, objets, animaux.",
      "Au lancement, posez votre téléphone devant vous, écran vers les autres, sans le regarder : votre nom s'affiche après 5 secondes.",
      "Chacun son tour, posez une question à voix haute. Les autres répondent seulement par oui ou non. L'appli n'indique pas à qui c'est.",
      "Si l'hôte a activé « On rejoue après un oui », un « oui » vous laisse poser une autre question ; sinon la main passe.",
      "Quand les autres confirment que vous avez trouvé, retournez votre téléphone et touchez « J'ai trouvé ».",
      "La manche finit quand tout le monde a trouvé, ou quand l'hôte la termine.",
    ],
    scoring: [
      "Le premier à trouver marque autant de points qu'il y avait de joueurs au début de la manche, le suivant un de moins, et ainsi de suite.",
      "Qui n'a pas trouvé quand l'hôte termine la manche ne marque rien.",
      "Les points s'additionnent d'une manche à l'autre.",
    ],
  },
} satisfies Record<string, GameRulesText>;

export type RulesGameId = keyof typeof GAME_RULES;

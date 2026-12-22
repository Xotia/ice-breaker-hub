// Questions de "Une famille en or". Toutes écrites pour ce jeu : les points sont
// inventés, ils ne viennent d'aucun sondage. Par question : 5 à 8 réponses, de la
// plus forte à la plus faible (points strictement décroissants), 100 au plus au
// total (vérifié par e2e/famille-en-or-logique.spec.ts).

export interface Answer {
  text: string;
  points: number;
}

export interface Question {
  id: string;
  text: string;
  answers: readonly Answer[];
}

/** Écriture compacte : « réponse », points. */
function q(id: string, text: string, answers: readonly (readonly [string, number])[]): Question {
  return { id, text, answers: answers.map(([answer, points]) => ({ text: answer, points })) };
}

export const QUESTIONS: readonly Question[] = [
  q("oublie-depart", "Citez une chose qu'on oublie souvent en partant en vacances.", [
    ["La brosse à dents", 31],
    ["Le chargeur du téléphone", 24],
    ["Le maillot de bain", 15],
    ["Les papiers d'identité", 11],
    ["La crème solaire", 9],
    ["Le pyjama", 6],
  ]),
  q("frigo-soiree", "Que trouve-t-on dans le frigo un soir de fête ?", [
    ["Des bouteilles", 34],
    ["Le fromage", 21],
    ["Un gâteau", 17],
    ["Des toasts", 12],
    ["La charcuterie", 8],
    ["Une salade", 5],
  ]),
  q("retard", "Citez une excuse pour expliquer son retard.", [
    ["Les embouteillages", 33],
    ["Le réveil n'a pas sonné", 26],
    ["Le train ou le bus en retard", 16],
    ["Impossible de se garer", 10],
    ["Les clés introuvables", 8],
    ["Les enfants", 4],
  ]),
  q("canape", "Que retrouve-t-on sous les coussins du canapé ?", [
    ["Des pièces de monnaie", 30],
    ["La télécommande", 27],
    ["Des miettes", 18],
    ["Une chaussette", 11],
    ["Un jouet", 7],
    ["Un stylo", 4],
    ["Un élastique à cheveux", 2],
  ]),
  q("minuit", "Que fait-on à minuit le 31 décembre ?", [
    ["On s'embrasse", 36],
    ["On trinque", 27],
    ["On envoie des messages", 14],
    ["On regarde le feu d'artifice", 10],
    ["On danse", 6],
    ["On prend des photos", 4],
  ]),
  q("resolution", "Citez une bonne résolution du 1er janvier.", [
    ["Faire du sport", 37],
    ["Manger mieux", 22],
    ["Arrêter de fumer", 15],
    ["Économiser", 10],
    ["Moins regarder son téléphone", 7],
    ["Voir plus ses proches", 4],
    ["Se coucher plus tôt", 3],
  ]),
  q("pique-nique", "Qu'emporte-t-on pour un pique-nique ?", [
    ["Des sandwichs", 29],
    ["Des chips", 22],
    ["Une nappe ou une couverture", 17],
    ["De l'eau", 13],
    ["Des fruits", 9],
    ["Une glacière", 6],
    ["Des gobelets", 3],
  ]),
  q("nuit-reveil", "Qu'est-ce qui peut vous réveiller en pleine nuit ?", [
    ["Un bruit dans la maison", 25],
    ["Une envie d'aller aux toilettes", 23],
    ["Un moustique", 17],
    ["Un bébé qui pleure", 13],
    ["Un cauchemar", 10],
    ["Un voisin bruyant", 7],
    ["La soif", 4],
  ]),
  q("salle-de-bain", "Citez un objet qu'on trouve dans une salle de bain.", [
    ["Une brosse à dents", 27],
    ["Une serviette", 22],
    ["Un miroir", 18],
    ["Du savon", 15],
    ["Du shampooing", 10],
    ["Un peigne", 5],
  ]),
  q("peur", "De quel animal les gens ont-ils le plus peur à la maison ?", [
    ["L'araignée", 45],
    ["La souris", 19],
    ["La guêpe", 13],
    ["Le serpent", 9],
    ["Le cafard", 7],
    ["La chauve-souris", 4],
  ]),
  q("chercher", "Qu'est-ce qu'on passe son temps à chercher ?", [
    ["Ses clés", 36],
    ["Son téléphone", 29],
    ["La télécommande", 14],
    ["Ses lunettes", 10],
    ["Une chaussette", 6],
    ["Son portefeuille", 4],
  ]),
  q("demenagement", "Que promet-on à ceux qui aident à déménager ?", [
    ["Une pizza", 38],
    ["Un apéro", 28],
    ["De leur rendre la pareille", 14],
    ["Un repas au restaurant", 9],
    ["De l'argent", 5],
  ]),
  q("enfant-refus", "Citez une chose qu'un enfant refuse souvent de faire.", [
    ["Aller se coucher", 30],
    ["Manger ses légumes", 26],
    ["Ranger sa chambre", 20],
    ["Prendre son bain", 11],
    ["Faire ses devoirs", 8],
    ["Se brosser les dents", 4],
  ]),
  q("plage", "Que voit-on sur une plage en été ?", [
    ["Des parasols", 28],
    ["Des serviettes", 23],
    ["Des châteaux de sable", 17],
    ["Des coquillages", 12],
    ["Des mouettes", 8],
    ["Un ballon", 6],
    ["Un marchand de glaces", 4],
  ]),
  q("cadeau-rate", "Citez un cadeau de Noël qui fait rarement plaisir.", [
    ["Des chaussettes", 39],
    ["Un pull moche", 24],
    ["Une bougie", 13],
    ["Un gel douche", 11],
    ["Une cravate", 8],
    ["Un bibelot", 4],
  ]),
  q("cinema", "Qu'est-ce qui agace au cinéma ?", [
    ["Les gens qui parlent", 35],
    ["Les téléphones allumés", 25],
    ["Le bruit du pop-corn", 16],
    ["Une grande tête devant soi", 11],
    ["Les coups de pied dans le siège", 8],
    ["La publicité", 4],
  ]),
  q("crepes", "Avec quoi garnit-on une crêpe sucrée ?", [
    ["De la pâte à tartiner", 33],
    ["Du sucre", 27],
    ["De la confiture", 17],
    ["Du miel", 8],
    ["De la chantilly", 6],
    ["De la banane", 5],
    ["Du citron", 3],
  ]),
  q("jeux-enfance", "Citez un jeu de cour de récréation.", [
    ["Le chat", 27],
    ["La marelle", 22],
    ["Cache-cache", 19],
    ["La corde à sauter", 12],
    ["Les billes", 9],
    ["L'élastique", 7],
    ["1, 2, 3, soleil", 3],
  ]),
  q("soiree-fin", "À quoi voit-on qu'une soirée se termine ?", [
    ["Des invités bâillent", 28],
    ["On cherche les manteaux", 24],
    ["Quelqu'un dort sur le canapé", 19],
    ["On commence à ranger", 15],
    ["La musique est coupée", 8],
    ["Il n'y a plus rien à boire", 5],
  ]),
  q("pluie", "Que fait-on un dimanche de pluie ?", [
    ["On regarde un film", 31],
    ["Une sieste", 23],
    ["Des jeux de société", 17],
    ["De la cuisine", 12],
    ["De la lecture", 8],
    ["Le ménage", 5],
    ["Un puzzle", 3],
  ]),
];

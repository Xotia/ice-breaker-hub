// Seed statique des paires de mots Undercover (v1 : pas de table en base).
//
// Sécurité : ce fichier ne doit JAMAIS être exposé via un contrôleur REST — un
// joueur pourrait déduire le mot secret par élimination en consultant la liste
// complète. Il est consommé uniquement côté service (`UndercoverGameService`).
export const UNDERCOVER_WORD_PAIRS: { civilian: string; undercover: string }[] =
  [
    // Faciles
    { civilian: 'Chat', undercover: 'Chien' },
    { civilian: 'Soleil', undercover: 'Lune' },
    { civilian: 'Pomme', undercover: 'Poire' },
    { civilian: 'Mer', undercover: 'Océan' },
    { civilian: 'Voiture', undercover: 'Moto' },
    { civilian: 'Été', undercover: 'Hiver' },
    { civilian: 'Pain', undercover: 'Croissant' },
    { civilian: 'Roi', undercover: 'Reine' },
    { civilian: 'Foot', undercover: 'Rugby' },
    { civilian: 'Piscine', undercover: 'Plage' },
    // Moyennes
    { civilian: 'Café', undercover: 'Thé' },
    { civilian: 'Guitare', undercover: 'Violon' },
    { civilian: 'Docteur', undercover: 'Infirmier' },
    { civilian: 'Facebook', undercover: 'Instagram' },
    { civilian: 'Pizza', undercover: 'Quiche' },
    { civilian: 'Train', undercover: 'Métro' },
    { civilian: 'Bibliothèque', undercover: 'Librairie' },
    { civilian: 'Cinéma', undercover: 'Théâtre' },
    { civilian: 'Vélo', undercover: 'Trottinette' },
    { civilian: 'Randonnée', undercover: 'Escalade' },
    // Difficiles
    { civilian: 'Rivière', undercover: 'Canal' },
    { civilian: 'Sculpture', undercover: 'Peinture' },
    { civilian: 'Whisky', undercover: 'Cognac' },
    { civilian: 'Poker', undercover: 'Belote' },
    { civilian: 'Roman', undercover: 'Nouvelle' },
    { civilian: 'Yoga', undercover: 'Pilates' },
    { civilian: 'Économie', undercover: 'Finance' },
    { civilian: 'Diplomate', undercover: 'Ambassadeur' },
    { civilian: 'Marathon', undercover: 'Triathlon' },
    { civilian: 'Podcast', undercover: 'Radio' },
  ];

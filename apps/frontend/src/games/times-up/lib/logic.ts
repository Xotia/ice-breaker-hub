// Logique pure de Time's Up : tirage, manches, tours, scores. Aucune
// dépendance à React ni au temps : le minuteur vit dans la page, qui appelle
// `endTurn` à l'échéance. Le hasard est injectable (`rng`) pour les tests.
//
// Règles retenues :
// - 3 manches avec les mêmes cartes ; la pile est remélangée à chaque manche ;
// - « Trouvé » donne 1 point à l'équipe qui joue et retire la carte de la pile ;
// - « Passer » remet la carte au fond de la pile ;
// - pile vide : la manche se termine, même s'il reste du temps ;
// - le temps restant d'un tour interrompu n'est pas reporté ;
// - les équipes jouent à tour de rôle, la rotation continue d'une manche à l'autre.

export type Rng = () => number;

export const ROUND_COUNT = 3;
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 4;

export type Phase =
  | "rules" // règle de la manche affichée
  | "handover" // « passe le téléphone à l'équipe X », cartes masquées
  | "turn" // minuteur en cours, carte visible
  | "roundEnd" // pile vide : récapitulatif de la manche
  | "results"; // fin des 3 manches

export interface TeamState {
  name: string;
  score: number;
}

export interface GameState {
  teams: TeamState[];
  /** Les cartes de la partie, identiques pour les 3 manches. */
  cards: string[];
  /** Index de la manche en cours, de 0 à 2. */
  round: number;
  /** Cartes restant à faire deviner dans la manche ; la carte courante est la première. */
  pile: string[];
  /** Index de l'équipe qui joue (ou qui va jouer). */
  teamIndex: number;
  phase: Phase;
  /** Points marqués par chaque équipe dans chaque manche : `roundScores[manche][équipe]`. */
  roundScores: number[][];
}

export interface RoundRule {
  title: string;
  rule: string;
}

export const ROUND_RULES: readonly RoundRule[] = [
  {
    title: "Description libre",
    rule: "Parle librement pour faire deviner la carte, sans dire un mot de son nom.",
  },
  {
    title: "Un seul mot",
    rule: "Un seul mot par carte pour la faire deviner. Les cartes sont les mêmes, tes équipiers les connaissent déjà.",
  },
  {
    title: "Mime",
    rule: "Pas un son, pas un mot : uniquement des gestes.",
  },
];

/** Mélange de Fisher-Yates, sans modifier le tableau d'entrée. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Tire `count` cartes distinctes dans le paquet (toutes si le paquet est plus petit). */
export function drawCards(deck: readonly string[], count: number, rng: Rng = Math.random): string[] {
  return shuffle(deck, rng).slice(0, Math.max(0, count));
}

/** Nom d'équipe affiché : le nom saisi, ou « Équipe N » s'il est vide. */
export function teamLabel(team: TeamState, index: number): string {
  return team.name.trim() || `Équipe ${index + 1}`;
}

/** Crée une partie : tirage des cartes, première manche annoncée. */
export function createGame(
  deck: readonly string[],
  teamNames: readonly string[],
  cardCount: number,
  rng: Rng = Math.random,
): GameState {
  if (teamNames.length < MIN_TEAMS || teamNames.length > MAX_TEAMS) {
    throw new Error(`Il faut entre ${MIN_TEAMS} et ${MAX_TEAMS} équipes`);
  }
  const cards = drawCards(deck, cardCount, rng);
  if (cards.length === 0) throw new Error("Aucune carte à jouer");
  return {
    teams: teamNames.map((name) => ({ name, score: 0 })),
    cards,
    round: 0,
    pile: shuffle(cards, rng),
    teamIndex: 0,
    phase: "rules",
    roundScores: Array.from({ length: ROUND_COUNT }, () => teamNames.map(() => 0)),
  };
}

/** De la règle de la manche à l'écran « passe le téléphone ». */
export function startRound(state: GameState): GameState {
  if (state.phase !== "rules") return state;
  return { ...state, phase: "handover" };
}

/** L'équipe a le téléphone en main : le minuteur démarre, la carte est visible. */
export function startTurn(state: GameState): GameState {
  if (state.phase !== "handover") return state;
  return { ...state, phase: "turn" };
}

/** Carte courante, visible seulement pendant un tour. */
export function currentCard(state: GameState): string | null {
  return state.phase === "turn" ? (state.pile[0] ?? null) : null;
}

/** « Trouvé » : +1 pour l'équipe, carte retirée ; pile vide = fin de manche. */
export function found(state: GameState): GameState {
  if (state.phase !== "turn" || state.pile.length === 0) return state;
  const teams = state.teams.map((t, i) => (i === state.teamIndex ? { ...t, score: t.score + 1 } : t));
  const roundScores = state.roundScores.map((row, r) =>
    r === state.round ? row.map((s, i) => (i === state.teamIndex ? s + 1 : s)) : row,
  );
  const pile = state.pile.slice(1);
  return { ...state, teams, roundScores, pile, phase: pile.length === 0 ? "roundEnd" : "turn" };
}

/** « Passer » : la carte retourne au fond de la pile. */
export function pass(state: GameState): GameState {
  if (state.phase !== "turn" || state.pile.length === 0) return state;
  const [first, ...rest] = state.pile;
  return { ...state, pile: [...rest, first] };
}

/** Temps écoulé : au tour de l'équipe suivante. Le temps restant n'est pas reporté. */
export function endTurn(state: GameState): GameState {
  if (state.phase !== "turn") return state;
  return { ...state, teamIndex: (state.teamIndex + 1) % state.teams.length, phase: "handover" };
}

/**
 * Après le récapitulatif d'une manche : règle de la suivante (pile remélangée,
 * équipe suivante en tête), ou résultats après la dernière.
 */
export function nextRound(state: GameState, rng: Rng = Math.random): GameState {
  if (state.phase !== "roundEnd") return state;
  if (state.round >= ROUND_COUNT - 1) return { ...state, phase: "results" };
  return {
    ...state,
    round: state.round + 1,
    pile: shuffle(state.cards, rng),
    teamIndex: (state.teamIndex + 1) % state.teams.length,
    phase: "rules",
  };
}

/** Indices des équipes en tête (plusieurs en cas d'égalité). */
export function winners(state: GameState): number[] {
  const best = Math.max(...state.teams.map((t) => t.score));
  return state.teams.flatMap((t, i) => (t.score === best ? [i] : []));
}

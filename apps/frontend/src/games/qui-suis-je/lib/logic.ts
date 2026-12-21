// Logique pure de "Qui suis-je ?" : tirage, tours, scores, épuisement du paquet.
// Aucune dépendance à React ; l'heure (`now`) et le hasard (`rng`) sont passés
// en paramètre pour les tests.
//
// Règles retenues :
// - un joueur à la fois porte le téléphone, chacun joue le même nombre de tours ;
// - « Trouvé » : +1 pour le joueur qui porte le téléphone ;
// - une carte affichée (trouvée, passée ou en cours à la fin du temps) ne
//   revient jamais dans la partie ;
// - paquet épuisé : le tour s'arrête et la partie se termine après son
//   récapitulatif, même s'il restait des tours à jouer.

import { shuffle, type Rng } from "../../times-up/lib/logic";

export const COUNTDOWN_MS = 3000;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export type Phase =
  | "ready" // « au tour de X », aucune carte visible
  | "countdown" // « mets le téléphone sur ton front »
  | "turn" // carte visible, minuteur en cours
  | "recap" // récapitulatif du tour
  | "results";

export type Outcome = "found" | "passed" | "timeout";

export interface Entry {
  card: string;
  outcome: Outcome;
}

export interface GameState {
  players: string[];
  turnsPerPlayer: number;
  turnSeconds: number;
  /** Cartes pas encore affichées ; la carte courante est la première. */
  pile: string[];
  /** Cartes affichées à chaque tour commencé ; le dernier est le tour en cours. */
  turns: Entry[][];
  /** Index du joueur qui joue (ou qui va jouer). */
  playerIndex: number;
  phase: Phase;
  /** Fin du décompte et fin du tour (époque en ms), fixées au lancement. */
  startsAt: number;
  endsAt: number;
}

export function createGame(
  deck: readonly string[],
  players: readonly string[],
  turnsPerPlayer: number,
  turnSeconds: number,
  rng: Rng = Math.random,
): GameState {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`Il faut entre ${MIN_PLAYERS} et ${MAX_PLAYERS} joueurs`);
  }
  if (deck.length === 0) throw new Error("Aucune carte à jouer");
  return {
    players: [...players],
    turnsPerPlayer,
    turnSeconds,
    pile: shuffle(deck, rng),
    turns: [],
    playerIndex: 0,
    phase: "ready",
    startsAt: 0,
    endsAt: 0,
  };
}

/** Le joueur est prêt : le décompte démarre, le tour s'enchaîne. */
export function launch(state: GameState, now: number): GameState {
  if (state.phase !== "ready") return state;
  const startsAt = now + COUNTDOWN_MS;
  return {
    ...state,
    phase: "countdown",
    startsAt,
    endsAt: startsAt + state.turnSeconds * 1000,
    turns: [...state.turns, []],
  };
}

/** Ajoute la carte courante au tour en cours et la retire du paquet. */
function consume(state: GameState, outcome: Outcome): GameState {
  const [card, ...pile] = state.pile;
  const current = state.turns[state.turns.length - 1];
  return { ...state, pile, turns: [...state.turns.slice(0, -1), [...current, { card, outcome }]] };
}

/** Fait avancer la partie selon l'heure : début du tour, puis fin du temps. */
export function tick(state: GameState, now: number): GameState {
  if (state.phase !== "countdown" && state.phase !== "turn") return state;
  if (now >= state.endsAt) return { ...consume(state, "timeout"), phase: "recap" };
  if (state.phase === "countdown" && now >= state.startsAt) return { ...state, phase: "turn" };
  return state;
}

/** « Trouvé » ou « Passé ». Un appui après l'échéance ne compte pas. */
export function answer(state: GameState, outcome: "found" | "passed", now: number): GameState {
  if (state.phase !== "turn") return state;
  if (now >= state.endsAt) return tick(state, now);
  const next = consume(state, outcome);
  return next.pile.length === 0 ? { ...next, phase: "recap" } : next;
}

export function totalTurns(state: GameState): number {
  return state.players.length * state.turnsPerPlayer;
}

/** Plus de tour à jouer : tous joués, ou paquet épuisé. */
export function isLastTurn(state: GameState): boolean {
  return state.pile.length === 0 || state.turns.length >= totalTurns(state);
}

/** Après le récapitulatif : joueur suivant, ou résultats. */
export function nextTurn(state: GameState): GameState {
  if (state.phase !== "recap") return state;
  if (isLastTurn(state)) return { ...state, phase: "results" };
  return { ...state, phase: "ready", playerIndex: state.turns.length % state.players.length };
}

export function foundCount(entries: readonly Entry[]): number {
  return entries.filter((e) => e.outcome === "found").length;
}

/** Score de chaque joueur, dans l'ordre de `players`. */
export function scores(state: GameState): number[] {
  return state.players.map((_, player) =>
    state.turns.reduce(
      (sum, turn, i) => (i % state.players.length === player ? sum + foundCount(turn) : sum),
      0,
    ),
  );
}

/** Indices des joueurs en tête (plusieurs en cas d'égalité). */
export function winners(state: GameState): number[] {
  const all = scores(state);
  const best = Math.max(...all);
  return all.flatMap((s, i) => (s === best ? [i] : []));
}

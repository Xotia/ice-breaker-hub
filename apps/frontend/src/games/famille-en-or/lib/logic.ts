// Logique pure de "Une famille en or" : manches, fautes, vol, cagnotte,
// annulation. Aucune dépendance à React ; le hasard (`rng`) est passé en
// paramètre pour les tests.
//
// Règles retenues :
// - le face-à-face se fait à l'oral ; l'animateur désigne l'équipe qui a la main ;
// - bonne réponse : ses points vont à la cagnotte ; réponse fausse : une faute ;
// - tableau complet : l'équipe qui a la main gagne la cagnotte ;
// - 3 fautes : l'autre équipe a une seule tentative de vol. Réussie, elle prend
//   toute la cagnotte (points de la réponse compris) ; sinon la première la garde ;
// - les réponses montrées après la fin de manche ne rapportent rien ;
// - « Annuler » remonte les actions de la manche en cours.
//
// Option « Chacun son tour » : la main change après chaque réponse, les points
// vont à l'équipe qui a trouvé (comptés en fin de manche), une équipe à 3 fautes
// ne joue plus de la manche, pas de vol. La manche finit quand tout est trouvé
// ou que les deux équipes sont sorties.

import { shuffle, type Rng } from "../../times-up/lib/logic";
import type { Question } from "../data/questions";

export const MAX_FAULTS = 3;
export const DEFAULT_ROUNDS = 5;
export const MAX_ROUNDS = 20;

export type TeamIndex = 0 | 1;
export type Rule = "emission" | "alternance";
export type Phase = "faceoff" | "play" | "steal" | "roundEnd" | "results";
/** `scored` : points à la cagnotte ; `shown` : montrée après la manche, sans points. */
export type AnswerState = "hidden" | "scored" | "shown";

export interface Round {
  phase: Phase;
  /** Équipe qui a la main ; `null` pendant le face-à-face. */
  control: TeamIndex | null;
  /** Fautes de l'équipe qui a la main (règle de l'émission). */
  faults: number;
  /** Fautes de chaque équipe (« Chacun son tour »). */
  teamFaults: [number, number];
  /** Points de la manche non terminée de chaque équipe (« Chacun son tour »). */
  roundPoints: [number, number];
  answers: AnswerState[];
  pot: number;
  /** Équipe qui a remporté la cagnotte, en fin de manche. */
  winner: TeamIndex | null;
  scores: [number, number];
}

export interface GameState extends Round {
  teams: [string, string];
  rule: Rule;
  /** Une question par manche, sans répétition. */
  questions: Question[];
  roundIndex: number;
  /** États précédents de la manche en cours, pour « Annuler ». */
  history: Round[];
}

export function otherTeam(team: TeamIndex): TeamIndex {
  return team === 0 ? 1 : 0;
}

function newRound(question: Question, scores: [number, number]): Round {
  return {
    phase: "faceoff",
    control: null,
    faults: 0,
    teamFaults: [0, 0],
    roundPoints: [0, 0],
    answers: question.answers.map(() => "hidden"),
    pot: 0,
    winner: null,
    scores,
  };
}

export function createGame(
  pool: readonly Question[],
  teams: [string, string],
  rounds: number,
  rng: Rng = Math.random,
  rule: Rule = "emission",
): GameState {
  if (pool.length === 0) throw new Error("Aucune question à jouer");
  const count = Math.max(1, Math.min(Math.trunc(rounds), MAX_ROUNDS, pool.length));
  const questions = shuffle(pool, rng).slice(0, count);
  return { ...newRound(questions[0], [0, 0]), teams, rule, questions, roundIndex: 0, history: [] };
}

export function currentQuestion(state: GameState): Question {
  return state.questions[state.roundIndex];
}

function snapshot(state: GameState): Round {
  const { phase, control, faults, teamFaults, roundPoints, answers, pot, winner, scores } = state;
  return { phase, control, faults, teamFaults, roundPoints, answers, pot, winner, scores };
}

/** Applique une action annulable. */
function act(state: GameState, change: Partial<Round>): GameState {
  return { ...state, ...change, history: [...state.history, snapshot(state)] };
}

function award(state: GameState, team: TeamIndex, pot: number): Partial<Round> {
  const scores: [number, number] = [...state.scores];
  scores[team] += pot;
  return { phase: "roundEnd", winner: team, pot, scores };
}

export function isOut(state: Round, team: TeamIndex): boolean {
  return state.teamFaults[team] >= MAX_FAULTS;
}

/**
 * « Chacun son tour », après une réponse : fin de manche (les points de la
 * manche rejoignent les scores) ou main à l'autre équipe si elle joue encore.
 */
function alternate(state: GameState, change: Partial<Round>): GameState {
  const next = { ...state, ...change };
  const over = next.answers.every((a) => a === "scored") || (isOut(next, 0) && isOut(next, 1));
  if (over) {
    const scores: [number, number] = [
      next.scores[0] + next.roundPoints[0],
      next.scores[1] + next.roundPoints[1],
    ];
    return act(state, { ...change, scores, phase: "roundEnd" });
  }
  const other = otherTeam(state.control!);
  return act(state, { ...change, control: isOut(next, other) ? state.control : other });
}

/** L'équipe désignée après le face-à-face prend la main. */
export function designate(state: GameState, team: TeamIndex): GameState {
  if (state.phase !== "faceoff") return state;
  return act(state, { phase: "play", control: team });
}

/** L'animateur touche une réponse : bonne réponse, vol réussi ou simple révélation. */
export function reveal(state: GameState, index: number): GameState {
  if (state.answers[index] !== "hidden") return state;
  const answers = [...state.answers];
  if (state.phase === "roundEnd") {
    answers[index] = "shown";
    return act(state, { answers });
  }
  if (state.control === null || (state.phase !== "play" && state.phase !== "steal")) return state;

  answers[index] = "scored";
  const { points } = currentQuestion(state).answers[index];
  if (state.rule === "alternance") {
    const roundPoints: [number, number] = [...state.roundPoints];
    roundPoints[state.control] += points;
    return alternate(state, { answers, roundPoints });
  }
  const pot = state.pot + points;
  if (state.phase === "steal") {
    return act(state, { answers, ...award(state, otherTeam(state.control), pot) });
  }
  if (answers.every((a) => a === "scored")) {
    return act(state, { answers, ...award(state, state.control, pot) });
  }
  return act(state, { answers, pot });
}

/** Réponse absente du tableau : une faute, ou le vol raté. */
export function wrong(state: GameState): GameState {
  if (state.control === null) return state;
  if (state.phase === "steal") return act(state, award(state, state.control, state.pot));
  if (state.phase !== "play") return state;
  if (state.rule === "alternance") {
    const teamFaults: [number, number] = [...state.teamFaults];
    teamFaults[state.control] += 1;
    return alternate(state, { teamFaults });
  }
  const faults = state.faults + 1;
  return act(state, { faults, phase: faults >= MAX_FAULTS ? "steal" : "play" });
}

/** Fin de manche : montre toutes les réponses restantes, sans points. */
export function revealRest(state: GameState): GameState {
  if (state.phase !== "roundEnd" || !state.answers.includes("hidden")) return state;
  return act(state, { answers: state.answers.map((a) => (a === "hidden" ? "shown" : a)) });
}

export function undo(state: GameState): GameState {
  if (state.phase === "results" || state.history.length === 0) return state;
  return { ...state, ...state.history[state.history.length - 1], history: state.history.slice(0, -1) };
}

export function isLastRound(state: GameState): boolean {
  return state.roundIndex >= state.questions.length - 1;
}

/** Après la fin de manche : manche suivante, ou résultats. */
export function nextRound(state: GameState): GameState {
  if (state.phase !== "roundEnd") return state;
  if (isLastRound(state)) return { ...state, phase: "results", history: [] };
  const roundIndex = state.roundIndex + 1;
  return {
    ...state,
    ...newRound(state.questions[roundIndex], state.scores),
    roundIndex,
    history: [],
  };
}

/** « Fin de la partie » : la cagnotte d'une manche non terminée n'est à personne. */
export function endGame(state: GameState): GameState {
  return { ...state, phase: "results", history: [] };
}

/** Équipes en tête (les deux en cas d'égalité). */
export function winners(state: GameState): TeamIndex[] {
  const [a, b] = state.scores;
  if (a === b) return [0, 1];
  return a > b ? [0] : [1];
}

/** Annonce de fin de manche. */
export function roundSummary(state: GameState): string {
  const points = (n: number) => `${n} point${n > 1 ? "s" : ""}`;
  if (state.rule === "alternance") {
    if (state.phase !== "roundEnd") return "";
    const [a, b] = state.teams.map((name, i) => `${name} marque ${points(state.roundPoints[i])}`);
    return `${a}, ${b}.`;
  }
  if (state.winner === null) return "";
  return `${state.teams[state.winner]} gagne ${points(state.pot)}.`;
}

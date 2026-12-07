// Store Zustand : état de partie "Tout Pile".
//
// Contrairement aux autres jeux de la plateforme, "Tout Pile" est 100% local (pass-and-play sur
// un seul appareil) : pas de Session/Player, pas de WebSocket, aucune synchronisation réseau. Le
// store fait donc entièrement autorité (rien à refléter depuis un serveur).
//
// L'équipe qui répond à une question donnée n'est pas stockée séparément : elle se dérive de
// `startingTeam` (tirage au sort au lancement) et de la parité de `roundIndex`, ce qui évite tout
// risque de dérive entre un champ "toggle" et l'index réel de la manche (voir `answeringTeamFor`).

import { create } from "zustand";
import { questions, type Question } from "../data/questions";
import { evaluateRound, effectiveTolerance, type Call } from "../config/scoring";

export type { Call };

export type TeamId = "a" | "b";

export interface Team {
  name: string;
  color: string;
  score: number;
}

export type RoundPhase = "question" | "guessing" | "reveal";

export interface RoundOutcome {
  answererPile: boolean;
  callCorrect: boolean;
  pointsA: number;
  pointsB: number;
}

interface GameStore {
  // --- Setup ---
  teams: Record<TeamId, Team>;
  defaultTolerance: number;

  // --- Pioche ---
  deck: Question[];
  discard: Question[];
  currentQuestion: Question | null;

  // --- Manche ---
  startingTeam: TeamId;
  roundIndex: number;
  phase: RoundPhase;
  answerGuess: number | null;
  guesserCall: Call | null;
  outcome: RoundOutcome | null;

  // --- Actions setup ---
  setTeamName: (team: TeamId, name: string) => void;
  setTeamColor: (team: TeamId, color: string) => void;
  setDefaultTolerance: (tolerance: number) => void;

  // --- Actions partie ---
  startGame: () => void;
  submitAnswer: (n: number) => void;
  submitCall: (call: Call) => void;
  nextQuestion: () => void;
  reset: () => void;
}

/** Équipe adverse d'une équipe donnée. */
export function otherTeam(team: TeamId): TeamId {
  return team === "a" ? "b" : "a";
}

/** Équipe qui répond à la question courante, dérivée de l'équipe de départ et du n° de manche. */
export function answeringTeamFor(startingTeam: TeamId, roundIndex: number): TeamId {
  return roundIndex % 2 === 0 ? startingTeam : otherTeam(startingTeam);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const DEFAULT_TEAMS: Record<TeamId, Team> = {
  a: { name: "", color: "#e74c3c", score: 0 },
  b: { name: "", color: "#3498db", score: 0 },
};

const INITIAL_ROUND_STATE = {
  deck: [] as Question[],
  discard: [] as Question[],
  currentQuestion: null as Question | null,
  startingTeam: "a" as TeamId,
  roundIndex: 0,
  phase: "question" as RoundPhase,
  answerGuess: null as number | null,
  guesserCall: null as Call | null,
  outcome: null as RoundOutcome | null,
};

export const useGameStore = create<GameStore>((set, get) => ({
  teams: DEFAULT_TEAMS,
  defaultTolerance: 0,
  ...INITIAL_ROUND_STATE,

  setTeamName: (team, name) =>
    set((s) => ({ teams: { ...s.teams, [team]: { ...s.teams[team], name } } })),
  setTeamColor: (team, color) =>
    set((s) => ({ teams: { ...s.teams, [team]: { ...s.teams[team], color } } })),
  setDefaultTolerance: (defaultTolerance) => set({ defaultTolerance }),

  startGame: () => {
    const shuffled = shuffle(questions);
    const [first, ...rest] = shuffled;
    const startingTeam: TeamId = Math.random() < 0.5 ? "a" : "b";

    set((s) => ({
      teams: {
        a: { ...s.teams.a, score: 0 },
        b: { ...s.teams.b, score: 0 },
      },
      deck: rest,
      discard: [],
      currentQuestion: first ?? null,
      startingTeam,
      roundIndex: 0,
      phase: "question",
      answerGuess: null,
      guesserCall: null,
      outcome: null,
    }));
  },

  submitAnswer: (n) => set({ answerGuess: n, phase: "guessing" }),

  submitCall: (call) => {
    const state = get();
    const { currentQuestion, answerGuess } = state;
    if (!currentQuestion || answerGuess === null) return;

    const tolerance = effectiveTolerance(currentQuestion, state.defaultTolerance);
    const result = evaluateRound(currentQuestion.answer, answerGuess, call, tolerance);

    const answeringTeam = answeringTeamFor(state.startingTeam, state.roundIndex);
    const guessingTeam = otherTeam(answeringTeam);

    const pointsByTeam: Record<TeamId, number> = { a: 0, b: 0 };
    pointsByTeam[answeringTeam] += result.pointsAnswerer;
    pointsByTeam[guessingTeam] += result.pointsGuesser;

    set({
      guesserCall: call,
      outcome: {
        answererPile: result.answererPile,
        callCorrect: result.callCorrect,
        pointsA: pointsByTeam.a,
        pointsB: pointsByTeam.b,
      },
      teams: {
        a: { ...state.teams.a, score: state.teams.a.score + pointsByTeam.a },
        b: { ...state.teams.b, score: state.teams.b.score + pointsByTeam.b },
      },
      phase: "reveal",
    });
  },

  nextQuestion: () => {
    const state = get();
    if (!state.currentQuestion) return;

    const pool = [...state.discard, state.currentQuestion];
    let deck = state.deck;
    let discard: Question[];

    if (deck.length > 0) {
      discard = pool;
    } else {
      // Pioche épuisée : on remélange la défausse (question courante incluse) pour continuer.
      deck = shuffle(pool);
      discard = [];
    }

    const [next, ...rest] = deck;

    set({
      currentQuestion: next ?? null,
      deck: rest,
      discard,
      roundIndex: state.roundIndex + 1,
      phase: "question",
      answerGuess: null,
      guesserCall: null,
      outcome: null,
    });
  },

  reset: () =>
    set({
      teams: DEFAULT_TEAMS,
      defaultTolerance: 0,
      ...INITIAL_ROUND_STATE,
    }),
}));

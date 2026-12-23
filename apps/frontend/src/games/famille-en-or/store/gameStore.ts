// Store Zustand de "Une famille en or" : réglages de l'accueil + partie en cours.
// Jeu 100 % local (l'appareil de l'animateur). Les règles sont dans lib/logic.ts.

import { create } from "zustand";
import { QUESTIONS } from "../data/questions";
import {
  DEFAULT_ROUNDS,
  createGame,
  designate,
  endGame,
  nextRound,
  reveal,
  revealRest,
  undo,
  wrong,
  type GameState,
  type Rule,
  type TeamIndex,
} from "../lib/logic";

const DEFAULT_NAMES: [string, string] = ["Équipe A", "Équipe B"];

interface Store {
  teamNames: [string, string];
  rounds: number;
  rule: Rule;
  game: GameState | null;

  setTeamName: (team: TeamIndex, name: string) => void;
  setRounds: (n: number) => void;
  setRule: (rule: Rule) => void;

  start: () => void;
  designate: (team: TeamIndex) => void;
  reveal: (index: number) => void;
  wrong: () => void;
  revealRest: () => void;
  next: () => void;
  undo: () => void;
  end: () => void;
  /** Efface la partie ; les réglages sont conservés pour « Rejouer ». */
  reset: () => void;
}

function apply(fn: (g: GameState) => GameState) {
  return (s: Store) => (s.game ? { game: fn(s.game) } : {});
}

export const useGameStore = create<Store>((set, get) => ({
  teamNames: [...DEFAULT_NAMES],
  rounds: DEFAULT_ROUNDS,
  rule: "emission",
  game: null,

  setTeamName: (team, name) =>
    set((s) => {
      const teamNames: [string, string] = [...s.teamNames];
      teamNames[team] = name;
      return { teamNames };
    }),
  setRounds: (rounds) => set({ rounds }),
  setRule: (rule) => set({ rule }),

  start: () => {
    const { teamNames, rounds, rule } = get();
    const names: [string, string] = [
      teamNames[0].trim() || DEFAULT_NAMES[0],
      teamNames[1].trim() || DEFAULT_NAMES[1],
    ];
    set({ game: createGame(QUESTIONS, names, rounds, Math.random, rule) });
  },
  designate: (team) => set(apply((g) => designate(g, team))),
  reveal: (index) => set(apply((g) => reveal(g, index))),
  wrong: () => set(apply(wrong)),
  revealRest: () => set(apply(revealRest)),
  next: () => set(apply(nextRound)),
  undo: () => set(apply(undo)),
  end: () => set(apply(endGame)),
  reset: () => set({ game: null }),
}));

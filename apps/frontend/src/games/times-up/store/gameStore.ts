// Store Zustand de "Time's Up" : réglages de l'accueil + partie en cours.
// Jeu 100 % local (un seul téléphone), aucune synchronisation réseau. Toutes
// les règles sont dans lib/logic.ts ; le store ne fait que les appliquer.

import { create } from "zustand";
import { CARDS } from "../data/cards";
import {
  createGame,
  endTurn,
  found,
  nextRound,
  pass,
  startRound,
  startTurn,
  type GameState,
} from "../lib/logic";

export const TURN_SECONDS_OPTIONS = [20, 30, 45, 60] as const;
export const CARD_COUNT_OPTIONS = [10, 20, 30, 40] as const;
export const DEFAULT_TURN_SECONDS = 30;
export const DEFAULT_CARD_COUNT = 30;
export const DEFAULT_TEAM_NAMES = ["Équipe 1", "Équipe 2", "Équipe 3", "Équipe 4"];

interface Store {
  teamCount: number;
  teamNames: string[];
  turnSeconds: number;
  cardCount: number;
  game: GameState | null;

  setTeamCount: (n: number) => void;
  setTeamName: (index: number, name: string) => void;
  setTurnSeconds: (s: number) => void;
  setCardCount: (n: number) => void;

  start: () => void;
  beginRound: () => void;
  beginTurn: () => void;
  found: () => void;
  pass: () => void;
  timeUp: () => void;
  continueAfterRound: () => void;
  /** Efface la partie ; les réglages sont conservés pour « Rejouer ». */
  reset: () => void;
}

function apply(fn: (g: GameState) => GameState) {
  return (s: Store) => (s.game ? { game: fn(s.game) } : {});
}

export const useGameStore = create<Store>((set, get) => ({
  teamCount: 2,
  teamNames: [...DEFAULT_TEAM_NAMES],
  turnSeconds: DEFAULT_TURN_SECONDS,
  cardCount: DEFAULT_CARD_COUNT,
  game: null,

  setTeamCount: (teamCount) => set({ teamCount }),
  setTeamName: (index, name) =>
    set((s) => ({ teamNames: s.teamNames.map((n, i) => (i === index ? name : n)) })),
  setTurnSeconds: (turnSeconds) => set({ turnSeconds }),
  setCardCount: (cardCount) => set({ cardCount }),

  start: () => {
    const { teamCount, teamNames, cardCount } = get();
    // Un nom vidé retombe sur « Équipe N » plutôt que d'afficher un blanc.
    const names = teamNames.slice(0, teamCount).map((n, i) => n.trim() || DEFAULT_TEAM_NAMES[i]);
    set({ game: createGame(CARDS, names, cardCount) });
  },
  beginRound: () => set(apply(startRound)),
  beginTurn: () => set(apply(startTurn)),
  found: () => set(apply(found)),
  pass: () => set(apply(pass)),
  timeUp: () => set(apply(endTurn)),
  continueAfterRound: () => set(apply((g) => nextRound(g))),
  reset: () => set({ game: null }),
}));

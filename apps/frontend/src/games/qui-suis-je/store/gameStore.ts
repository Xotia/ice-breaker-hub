// Store Zustand de "Qui suis-je ?" : réglages de l'accueil + partie en cours.
// Jeu 100 % local (un seul téléphone). Les règles sont dans lib/logic.ts.

import { create } from "zustand";
import { CATEGORIES, type CategoryId } from "../../times-up/data/cards";
import {
  MAX_PLAYERS,
  answer,
  createGame,
  launch,
  nextTurn,
  tick,
  type GameState,
} from "../lib/logic";

export const TURN_SECONDS_OPTIONS = [30, 60, 90] as const;
export const TURNS_PER_PLAYER_OPTIONS = [1, 2, 3] as const;
const DEFAULT_NAMES = Array.from({ length: MAX_PLAYERS }, (_, i) => `Joueur ${i + 1}`);

/** Cartes des catégories cochées. */
export function deckFor(selected: readonly CategoryId[]): string[] {
  return CATEGORIES.filter((c) => selected.includes(c.id)).flatMap((c): readonly string[] => c.cards);
}

interface Store {
  playerCount: number;
  playerNames: string[];
  turnsPerPlayer: number;
  turnSeconds: number;
  categories: CategoryId[];
  game: GameState | null;

  setPlayerCount: (n: number) => void;
  setPlayerName: (index: number, name: string) => void;
  setTurnsPerPlayer: (n: number) => void;
  setTurnSeconds: (s: number) => void;
  toggleCategory: (id: CategoryId) => void;

  start: () => void;
  launch: () => void;
  tick: () => void;
  answer: (outcome: "found" | "passed") => void;
  next: () => void;
  /** Efface la partie ; les réglages sont conservés pour « Rejouer ». */
  reset: () => void;
}

function apply(fn: (g: GameState) => GameState) {
  return (s: Store) => (s.game ? { game: fn(s.game) } : {});
}

export const useGameStore = create<Store>((set, get) => ({
  playerCount: 2,
  playerNames: [...DEFAULT_NAMES],
  turnsPerPlayer: 1,
  turnSeconds: 60,
  categories: ["personnes", "personnages"],
  game: null,

  setPlayerCount: (playerCount) => set({ playerCount }),
  setPlayerName: (index, name) =>
    set((s) => ({ playerNames: s.playerNames.map((n, i) => (i === index ? name : n)) })),
  setTurnsPerPlayer: (turnsPerPlayer) => set({ turnsPerPlayer }),
  setTurnSeconds: (turnSeconds) => set({ turnSeconds }),
  toggleCategory: (id) =>
    set((s) => ({
      categories: s.categories.includes(id)
        ? s.categories.filter((c) => c !== id)
        : [...s.categories, id],
    })),

  start: () => {
    const { playerCount, playerNames, turnsPerPlayer, turnSeconds, categories } = get();
    const names = playerNames.slice(0, playerCount).map((n, i) => n.trim() || DEFAULT_NAMES[i]);
    set({ game: createGame(deckFor(categories), names, turnsPerPlayer, turnSeconds) });
  },
  launch: () => set(apply((g) => launch(g, Date.now()))),
  tick: () => set(apply((g) => tick(g, Date.now()))),
  answer: (outcome) => set(apply((g) => answer(g, outcome, Date.now()))),
  next: () => set(apply(nextTurn)),
  reset: () => set({ game: null }),
}));

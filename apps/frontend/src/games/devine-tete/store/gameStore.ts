// État reçu du serveur (voir `devine-tete.view.ts`) : il remplace tout à chaque
// changement. Aucune identité joueur ici, elle vit dans `AuthContext`.

import { create } from "zustand";

export interface PlayerRef {
  playerId: string;
  pseudo: string;
  avatar: string;
  left: boolean;
}

export interface View {
  sessionId: string;
  you: string;
  hostPlayerId: string | null;
  ended: boolean;
  phase: "lobby" | "round" | "recap";
  round: number;
  replayAfterYes: boolean;
  categories: string[];
  availableCategories: { id: string; label: string; count: number }[];
  players: (PlayerRef & { connected: boolean })[];
  progress: { found: number; total: number };
  /** `null` : arrivé en cours de manche. */
  me: { name: string; rank: number | null; points: number } | null;
  ranking: (PlayerRef & { name: string; rank: number | null; points: number })[];
  scores: (PlayerRef & { points: number })[];
}

interface GameStore {
  view: View | null;
  errorMessage: string | null;
  hostNotice: boolean;
  setView: (view: View) => void;
  setError: (message: string | null) => void;
  dismissHostNotice: () => void;
  reset: () => void;
}

const EMPTY = { view: null, errorMessage: null, hostNotice: false };

export const useGameStore = create<GameStore>((set) => ({
  ...EMPTY,
  setView: (view) =>
    set(({ view: previous, hostNotice }) => ({
      view,
      // La main vient de nous être passée en cours de partie.
      hostNotice:
        hostNotice ||
        (previous?.sessionId === view.sessionId &&
          previous.hostPlayerId !== view.you &&
          view.hostPlayerId === view.you),
    })),
  setError: (errorMessage) => set({ errorMessage }),
  dismissHostNotice: () => set({ hostNotice: false }),
  reset: () => set(EMPTY),
}));

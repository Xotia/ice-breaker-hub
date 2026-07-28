import { create } from "zustand";

export interface Player {
  id: string;
  pseudo: string;
  avatar: string;
  sessionId: string;
  isHost: boolean;
}

export interface Card {
  id: number;
  critique: string;
  answer: string;
}

export interface Turn {
  id: string;
  gameId: string;
  cardId: number;
  card?: Card;
  order: number;
  revealedAt?: string;
  winnerId?: string;
  status: "pending" | "active" | "ended";
}

export interface Score {
  playerId: string;
  pseudo: string;
  avatar: string;
  score: number;
}

export interface Game {
  id: string;
  sessionId: string;
  nbCards: number;
  status: "waiting" | "playing" | "ended";
  startedAt?: string;
  endedAt?: string;
  currentTurnIndex: number;
  turns?: Turn[];
}

export interface Session {
  id: string;
  createdAt: string;
  hostPlayerId: string;
  nbCards: number;
}

interface GameStore {
  // Session & lobby
  session: Session | null;
  players: Player[];
  nbCards: number;

  // Active game
  game: Game | null;
  currentTurn: Turn | null;
  timerSeconds: number;
  buzzedPlayerId: string | null;
  activeBuzzId: string | null;
  hasPlayerBuzzed: boolean;
  pendingAnswer: string | null;
  scores: Score[];
  answerSeconds: number | null;
  lastCorrectAnswer: string | null;
  lastTurnWinnerId: string | null;

  // Results
  finalScores: Score[] | null;
  endedTurns: Turn[];

  // Actions
  setSession: (session: Session) => void;
  setPlayers: (players: Player[]) => void;
  setNbCards: (n: number) => void;
  setGame: (game: Game) => void;
  setCurrentTurn: (turn: Turn | null) => void;
  setTimerSeconds: (s: number) => void;
  setBuzzedPlayer: (playerId: string | null, buzzId: string | null) => void;
  setHasPlayerBuzzed: (v: boolean) => void;
  setPendingAnswer: (a: string | null) => void;
  setScores: (scores: Score[]) => void;
  setAnswerSeconds: (s: number | null) => void;
  setLastCorrectAnswer: (a: string | null) => void;
  setLastTurnWinnerId: (id: string | null) => void;
  setFinalScores: (scores: Score[]) => void;
  addEndedTurn: (turn: Turn) => void;
  reset: () => void;
}

const initialState = {
  session: null,
  players: [],
  nbCards: 20,
  game: null,
  currentTurn: null,
  timerSeconds: 30,
  buzzedPlayerId: null,
  activeBuzzId: null,
  hasPlayerBuzzed: false,
  pendingAnswer: null,
  scores: [],
  answerSeconds: null,
  lastCorrectAnswer: null,
  lastTurnWinnerId: null,
  finalScores: null,
  endedTurns: [],
};

export const useGameStore = create<GameStore>((set) => ({
  ...initialState,

  setSession: (session) => set({ session, nbCards: session.nbCards }),
  setPlayers: (players) => set({ players }),
  setNbCards: (nbCards) => set({ nbCards }),
  setGame: (game) => set({ game }),
  setCurrentTurn: (currentTurn) => set({ currentTurn }),
  setTimerSeconds: (timerSeconds) => set({ timerSeconds }),
  setBuzzedPlayer: (buzzedPlayerId, activeBuzzId) =>
    set({ buzzedPlayerId, activeBuzzId }),
  setHasPlayerBuzzed: (hasPlayerBuzzed) => set({ hasPlayerBuzzed }),
  setPendingAnswer: (pendingAnswer) => set({ pendingAnswer }),
  setScores: (scores) => set({ scores }),
  setAnswerSeconds: (answerSeconds) => set({ answerSeconds }),
  setLastCorrectAnswer: (lastCorrectAnswer) => set({ lastCorrectAnswer }),
  setLastTurnWinnerId: (lastTurnWinnerId) => set({ lastTurnWinnerId }),
  setFinalScores: (finalScores) => set({ finalScores }),
  addEndedTurn: (turn) =>
    set((state) => ({ endedTurns: [...state.endedTurns, turn] })),

  reset: () =>
    set({
      game: null,
      currentTurn: null,
      timerSeconds: 30,
      buzzedPlayerId: null,
      activeBuzzId: null,
      hasPlayerBuzzed: false,
      pendingAnswer: null,
      scores: [],
      answerSeconds: null,
      lastCorrectAnswer: null,
      lastTurnWinnerId: null,
      finalScores: null,
      endedTurns: [],
    }),
}));

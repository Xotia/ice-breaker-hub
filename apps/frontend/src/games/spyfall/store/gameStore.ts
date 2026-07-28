// Store Zustand : état du jeu Spyfall en cours.
//
// Séparé de l'identité joueur (AuthContext) : ce store ne contient que l'état de
// la partie/manche, alimenté par les événements WebSocket (voir useSocketEvents).
// Le backend fait autorité — le store ne fait que refléter ce qu'il reçoit.

import { create } from 'zustand';
import type {
  ISession,
  ISpyfallGame,
  ISpyfallRole,
  ISpyfallRound,
  ISpyfallScore,
  IPlayer,
} from '@spyfall/shared';

/** Progression du vote, sans révéler les choix (qui a voté, pas pour qui). */
export interface VoteState {
  votesCount: number;
  hasVoted: string[];
}

/** Résultat d'un vote résolu (payload `vote-resolved`). */
export interface VoteResult {
  accusedPlayerId: string | null;
  wasImposter: boolean;
}

interface GameStore {
  // --- Lobby ---
  session: ISession | null;
  players: IPlayer[];
  isHost: boolean;

  // --- Manche en cours ---
  game: ISpyfallGame | null;
  round: ISpyfallRound | null;
  myRole: ISpyfallRole | null;

  // --- Vote / résultats ---
  voteState: VoteState;
  voteResult: VoteResult | null;
  revealedRoles: ISpyfallRole[]; // rôles révélés en fin de manche
  scores: ISpyfallScore[];

  // --- Feedback ---
  errorMessage: string | null; // dernier message d'erreur serveur (`error` event)

  // --- Setters ---
  setSession: (session: ISession | null) => void;
  setPlayers: (players: IPlayer[]) => void;
  setIsHost: (isHost: boolean) => void;
  setGame: (game: ISpyfallGame | null) => void;
  setRound: (round: ISpyfallRound | null) => void;
  setMyRole: (role: ISpyfallRole | null) => void;
  setVoteState: (voteState: VoteState) => void;
  setVoteResult: (voteResult: VoteResult | null) => void;
  setRevealedRoles: (roles: ISpyfallRole[]) => void;
  setScores: (scores: ISpyfallScore[]) => void;
  setError: (message: string | null) => void;

  /** Réinitialise l'état d'une manche (conserve session/players/isHost/scores). */
  resetRound: () => void;
  /** Réinitialise complètement le store (retour au hub). */
  reset: () => void;
}

const EMPTY_VOTE_STATE: VoteState = { votesCount: 0, hasVoted: [] };

const initialGameState = {
  game: null,
  round: null,
  myRole: null,
  voteState: EMPTY_VOTE_STATE,
  voteResult: null,
  revealedRoles: [] as ISpyfallRole[],
};

export const useGameStore = create<GameStore>((set) => ({
  session: null,
  players: [],
  isHost: false,
  ...initialGameState,
  scores: [],
  errorMessage: null,

  setSession: (session) => set({ session }),
  setPlayers: (players) => set({ players }),
  setIsHost: (isHost) => set({ isHost }),
  setGame: (game) => set({ game }),
  setRound: (round) => set({ round }),
  setMyRole: (myRole) => set({ myRole }),
  setVoteState: (voteState) => set({ voteState }),
  setVoteResult: (voteResult) => set({ voteResult }),
  setRevealedRoles: (revealedRoles) => set({ revealedRoles }),
  setScores: (scores) => set({ scores }),
  setError: (errorMessage) => set({ errorMessage }),

  resetRound: () =>
    set({
      round: null,
      myRole: null,
      voteState: EMPTY_VOTE_STATE,
      voteResult: null,
      revealedRoles: [],
    }),

  reset: () =>
    set({
      session: null,
      players: [],
      isHost: false,
      ...initialGameState,
      scores: [],
      errorMessage: null,
    }),
}));

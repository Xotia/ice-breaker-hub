// Store Zustand : état de la partie Rank King en cours.
//
// Séparé de l'identité joueur (AuthContext). Le serveur fait autorité : le
// store reflète ce qu'il reçoit. Le thème (`theme`) n'est connu que du Roi
// avant la révélation ; `roundEnded` le porte pour tous ensuite.

import { create } from 'zustand';
import { deadlineIn, type Deadline } from '../../../lib/deadline';
import {
  RankKingPhase,
  type IPlayer,
  type IRankKingGameEnded,
  type IRankKingRankedPlayer,
  type IRankKingRoundEnded,
  type IRankKingRoundView,
  type IRankKingScore,
  type ISession,
} from '@rank-king/shared';

/** Config de partie : nombre de manches choisi, `null` = automatique. */
export interface RankKingConfig {
  roundsSetting: number | null;
  /** Chrono du vote en secondes, `null` = sans chrono. */
  voteSeconds: number | null;
}

interface GameStore {
  session: ISession | null;
  players: IPlayer[];
  isHost: boolean;
  config: RankKingConfig;

  round: IRankKingRoundView | null;
  /** Fin du vote, comptée depuis la réception ; `null` sans chrono. */
  deadline: Deadline | null;
  /** Thème secret, reçu par le Roi seul. */
  theme: string | null;
  /** Manche révélée (ou annulée). */
  roundEnded: IRankKingRoundEnded | null;
  scores: IRankKingScore[];

  gameEnded: IRankKingGameEnded | null;
  hostNotice: boolean;
  errorMessage: string | null;

  setSession: (session: ISession | null) => void;
  setPlayers: (players: IPlayer[]) => void;
  setIsHost: (isHost: boolean) => void;
  setConfig: (config: RankKingConfig) => void;
  /** Nouvelle manche, ou resynchronisation : remplace tout l'état de manche. */
  startRound: (round: IRankKingRoundView, players: IPlayer[]) => void;
  setTheme: (roundId: string, theme: string) => void;
  changePhase: (change: {
    phase: RankKingPhase;
    ranking: IRankKingRankedPlayer[] | null;
    options: string[] | null;
    voteRemainingMs: number | null;
  }) => void;
  setHasVoted: (hasVoted: string[]) => void;
  setMyVote: (optionIndex: number) => void;
  endRound: (ended: IRankKingRoundEnded) => void;
  setError: (message: string | null) => void;
  removeDeparted: (playerId: string) => void;
  applyHostChange: (hostPlayerId: string, myPlayerId: string | null) => void;
  setGameEnded: (gameEnded: IRankKingGameEnded) => void;
  setHostNotice: (hostNotice: boolean) => void;
  reset: () => void;
}

const DEFAULT_CONFIG: RankKingConfig = { roundsSetting: null, voteSeconds: null };

const toDeadline = (ms: number | null): Deadline | null =>
  ms === null ? null : deadlineIn(ms);

const initialRoundState = {
  round: null,
  deadline: null,
  theme: null,
  roundEnded: null,
};

export const useGameStore = create<GameStore>((set, get) => ({
  session: null,
  players: [],
  isHost: false,
  config: DEFAULT_CONFIG,
  ...initialRoundState,
  scores: [],
  gameEnded: null,
  hostNotice: false,
  errorMessage: null,

  setSession: (session) => set({ session }),
  setPlayers: (players) => set({ players }),
  setIsHost: (isHost) => set({ isHost }),
  setConfig: (config) => set({ config }),
  startRound: (round, players) =>
    set({
      ...initialRoundState,
      round,
      players,
      deadline: toDeadline(round.voteRemainingMs),
    }),
  setTheme: (roundId, theme) => {
    if (get().round?.id === roundId) set({ theme });
  },
  changePhase: ({ phase, ranking, options, voteRemainingMs }) => {
    const round = get().round;
    if (!round) return;
    set({
      round: { ...round, phase, ranking, options, voteRemainingMs, hasVoted: [], myVote: null },
      deadline: toDeadline(voteRemainingMs),
    });
  },
  setHasVoted: (hasVoted) => {
    const round = get().round;
    if (round) set({ round: { ...round, hasVoted } });
  },
  setMyVote: (myVote) => {
    const round = get().round;
    if (round) set({ round: { ...round, myVote } });
  },
  endRound: (roundEnded) => {
    const round = get().round;
    set({
      roundEnded,
      scores: roundEnded.scores,
      round: round ? { ...round, phase: RankKingPhase.REVEAL } : round,
    });
  },
  setError: (errorMessage) => set({ errorMessage }),
  removeDeparted: (playerId) =>
    set({ players: get().players.filter((p) => p.id !== playerId) }),
  applyHostChange: (hostPlayerId, myPlayerId) => {
    const becameHost = myPlayerId === hostPlayerId && !get().isHost;
    set({
      players: get().players.map((p) => ({
        ...p,
        isHost: p.id === hostPlayerId,
      })),
      isHost: myPlayerId === hostPlayerId,
      hostNotice: becameHost ? true : get().hostNotice,
    });
  },
  setGameEnded: (gameEnded) => set({ gameEnded }),
  setHostNotice: (hostNotice) => set({ hostNotice }),

  reset: () =>
    set({
      session: null,
      players: [],
      isHost: false,
      config: DEFAULT_CONFIG,
      ...initialRoundState,
      scores: [],
      gameEnded: null,
      hostNotice: false,
      errorMessage: null,
    }),
}));

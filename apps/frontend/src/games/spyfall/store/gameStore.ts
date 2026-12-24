// Store Zustand : état du jeu Spyfall en cours.
//
// Séparé de l'identité joueur (AuthContext) : ce store ne contient que l'état de
// la partie/manche, alimenté par les événements WebSocket (voir useSocketEvents).
// Le backend fait autorité — le store ne fait que refléter ce qu'il reçoit.

import { create } from 'zustand';
import { deadlineIn, type Deadline } from '../../../lib/deadline';
import type {
  ISession,
  ISpyfallGame,
  ISpyfallGameEnded,
  ISpyfallRole,
  ISpyfallRound,
  ISpyfallScore,
  IPlayer,
  SpyfallRule,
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
  /** Chrono réglé par l'hôte ; `null` : sans chrono. */
  discussionMinutes: number | null;
  /** Règle d'accusation choisie par l'hôte. */
  rule: SpyfallRule;

  // --- Manche en cours ---
  game: ISpyfallGame | null;
  round: ISpyfallRound | null;
  /** Fin du chrono, comptée depuis la réception ; `null` sans chrono. */
  deadline: Deadline | null;
  myRole: ISpyfallRole | null;

  // --- Vote / résultats ---
  voteState: VoteState;
  voteResult: VoteResult | null;
  revealedRoles: ISpyfallRole[]; // rôles révélés en fin de manche
  scores: ISpyfallScore[];
  /** Joueurs partis qui avaient un rôle dans la manche révélée (pour leurs pseudos). */
  departedPlayers: IPlayer[];

  // --- Fin de partie et hôte ---
  /** Classement final ; non nul = partie terminée (écran de fin à la place du jeu). */
  gameEnded: ISpyfallGameEnded | null;
  /** Vrai quand le joueur vient de devenir hôte : affiche l'avis de changement d'hôte. */
  hostNotice: boolean;

  // --- Feedback ---
  errorMessage: string | null; // dernier message d'erreur serveur (`error` event)

  // --- Setters ---
  setSession: (session: ISession | null) => void;
  setPlayers: (players: IPlayer[]) => void;
  setIsHost: (isHost: boolean) => void;
  setDiscussionMinutes: (discussionMinutes: number | null) => void;
  setRule: (rule: SpyfallRule) => void;
  setGame: (game: ISpyfallGame | null) => void;
  setRound: (round: ISpyfallRound | null) => void;
  setRemaining: (ms: number | null) => void;
  setMyRole: (role: ISpyfallRole | null) => void;
  setVoteState: (voteState: VoteState) => void;
  setVoteResult: (voteResult: VoteResult | null) => void;
  setRevealedRoles: (roles: ISpyfallRole[]) => void;
  setScores: (scores: ISpyfallScore[]) => void;
  setError: (message: string | null) => void;
  setDepartedPlayers: (players: IPlayer[]) => void;
  /** Retire un joueur parti de la liste. */
  removeDeparted: (playerId: string) => void;
  /** Applique un changement d'hôte ; `myPlayerId` dit si c'est le joueur courant. */
  applyHostChange: (hostPlayerId: string, myPlayerId: string | null) => void;
  setGameEnded: (gameEnded: ISpyfallGameEnded) => void;
  setHostNotice: (hostNotice: boolean) => void;

  /** Réinitialise l'état d'une manche (conserve session/players/isHost/scores). */
  resetRound: () => void;
  /** Réinitialise complètement le store (retour au hub). */
  reset: () => void;
}

const EMPTY_VOTE_STATE: VoteState = { votesCount: 0, hasVoted: [] };

const initialGameState = {
  game: null,
  round: null,
  deadline: null,
  myRole: null,
  voteState: EMPTY_VOTE_STATE,
  voteResult: null,
  revealedRoles: [] as ISpyfallRole[],
  departedPlayers: [] as IPlayer[],
};

export const useGameStore = create<GameStore>((set, get) => ({
  session: null,
  players: [],
  isHost: false,
  discussionMinutes: null,
  rule: 'until-found',
  ...initialGameState,
  scores: [],
  gameEnded: null,
  hostNotice: false,
  errorMessage: null,

  setSession: (session) => set({ session }),
  setPlayers: (players) => set({ players }),
  setIsHost: (isHost) => set({ isHost }),
  setDiscussionMinutes: (discussionMinutes) => set({ discussionMinutes }),
  setRule: (rule) => set({ rule }),
  setGame: (game) => set({ game }),
  setRound: (round) => set({ round }),
  setRemaining: (ms) => set({ deadline: ms === null ? null : deadlineIn(ms) }),
  setMyRole: (myRole) => set({ myRole }),
  setVoteState: (voteState) => set({ voteState }),
  setVoteResult: (voteResult) => set({ voteResult }),
  setRevealedRoles: (revealedRoles) => set({ revealedRoles }),
  setScores: (scores) => set({ scores }),
  setError: (errorMessage) => set({ errorMessage }),
  setDepartedPlayers: (departedPlayers) => set({ departedPlayers }),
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

  resetRound: () =>
    set({
      round: null,
      deadline: null,
      myRole: null,
      voteState: EMPTY_VOTE_STATE,
      voteResult: null,
      revealedRoles: [],
      departedPlayers: [],
    }),

  reset: () =>
    set({
      session: null,
      players: [],
      isHost: false,
      discussionMinutes: null,
      rule: 'until-found',
      ...initialGameState,
      scores: [],
      gameEnded: null,
      hostNotice: false,
      errorMessage: null,
    }),
}));

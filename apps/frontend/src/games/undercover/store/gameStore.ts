// Store Zustand : état du jeu Undercover en cours.
//
// Séparé de l'identité joueur (AuthContext) : ce store ne contient que l'état
// de la partie/manche, alimenté par les événements WebSocket (voir
// useSocketEvents). Le backend fait autorité — le store ne fait que refléter
// ce qu'il reçoit.
//
// Particularité Undercover : le serveur ne diffuse jamais la liste complète
// des rôles/identités/mots en cours de manche (seul `myRole` — le rôle privé
// du joueur — et, en fin de manche, `revealedRoles` sont connus). Le statut
// d'élimination (`eliminatedPlayerIds`, booléen par joueur uniquement) est
// alimenté de deux façons complémentaires : en direct via les événements
// `VOTE_RESOLVED` (`addEliminated`), et intégralement reconstruit à chaque
// `ROUND_STARTED` — y compris lors d'une resynchronisation (reconnexion /
// rechargement) — via `setEliminatedPlayerIds`, qui porte désormais le
// statut cumulé complet et non plus seulement la dernière élimination.

import { create } from 'zustand';
import type {
  IPlayer,
  ISession,
  IUndercoverGameEnded,
  IUndercoverRole,
  IUndercoverRound,
  IUndercoverScore,
  UndercoverWinner,
} from '@undercover/shared';

/** Config de partie (nombre d'undercover, Mr. White activé). */
export interface UndercoverConfig {
  undercoverCount: number;
  mrWhiteEnabled: boolean;
}

/** Progression du vote, sans révéler les choix (qui a voté, pas pour qui). */
export interface VoteState {
  votesCount: number;
  hasVoted: string[];
}

/** Résultat d'un vote résolu (payload `vote-resolved`). */
export interface VoteResolvedState {
  eliminatedPlayerId: string | null;
  roleOfEliminated: string | null;
  tie: boolean;
}

/** Résultat d'une devinette Mr. White (payload `mrwhite-guess-result`). */
export interface MrWhiteGuessResultState {
  playerId: string;
  correct: boolean;
  guessedWord: string;
}

/** Manche entièrement révélée (payload `round-ended`.round). */
export type RevealedRound = IUndercoverRound & {
  civilianWord: string;
  undercoverWord: string;
};

interface GameStore {
  // --- Lobby ---
  session: ISession | null;
  players: IPlayer[];
  isHost: boolean;
  config: UndercoverConfig;

  // --- Manche en cours ---
  round: IUndercoverRound | null;
  myRole: IUndercoverRole | null;
  eliminatedPlayerIds: string[]; // accumulé en direct sur la manche (voir note ci-dessus)

  // --- Vote ---
  voteState: VoteState;
  voteResolved: VoteResolvedState | null;

  // --- Mr. White ---
  mrWhiteGuessResult: MrWhiteGuessResultState | null;

  // --- Fin de manche ---
  revealedRound: RevealedRound | null;
  revealedRoles: IUndercoverRole[];
  winner: UndercoverWinner | null;
  scores: IUndercoverScore[];
  /** Joueurs partis qui avaient un rôle dans la manche révélée (pour leurs pseudos). */
  departedPlayers: IPlayer[];

  // --- Fin de partie et hôte ---
  /** Classement final ; non nul = partie terminée (écran de fin à la place du jeu). */
  gameEnded: IUndercoverGameEnded | null;
  /** Vrai quand le joueur vient de devenir hôte : affiche l'avis de changement d'hôte. */
  hostNotice: boolean;

  // --- Feedback ---
  errorMessage: string | null;

  // --- Setters ---
  setSession: (session: ISession | null) => void;
  setPlayers: (players: IPlayer[]) => void;
  setIsHost: (isHost: boolean) => void;
  setConfig: (config: UndercoverConfig) => void;
  setRound: (round: IUndercoverRound | null) => void;
  setMyRole: (role: IUndercoverRole | null) => void;
  addEliminated: (playerId: string) => void;
  setEliminatedPlayerIds: (playerIds: string[]) => void;
  setVoteState: (voteState: VoteState) => void;
  clearVoteState: () => void;
  setVoteResolved: (voteResolved: VoteResolvedState | null) => void;
  setMrWhiteGuessResult: (result: MrWhiteGuessResultState | null) => void;
  setRoundEnded: (payload: {
    round: RevealedRound;
    roles: IUndercoverRole[];
    winner: UndercoverWinner | null;
    scores: IUndercoverScore[];
    departedPlayers: IPlayer[];
  }) => void;
  setError: (message: string | null) => void;
  /** Retire un joueur parti de la liste et le compte comme éliminé de la manche. */
  removeDeparted: (playerId: string) => void;
  /** Applique un changement d'hôte ; `myPlayerId` dit si c'est le joueur courant. */
  applyHostChange: (hostPlayerId: string, myPlayerId: string | null) => void;
  setGameEnded: (gameEnded: IUndercoverGameEnded) => void;
  setHostNotice: (hostNotice: boolean) => void;

  /** Réinitialise l'état d'une manche (conserve session/players/isHost/config/scores). */
  resetRound: () => void;
  /** Réinitialise complètement le store (retour au hub). */
  reset: () => void;
}

const EMPTY_VOTE_STATE: VoteState = { votesCount: 0, hasVoted: [] };
const DEFAULT_CONFIG: UndercoverConfig = {
  undercoverCount: 1,
  mrWhiteEnabled: false,
};

const initialRoundState = {
  round: null,
  myRole: null,
  eliminatedPlayerIds: [] as string[],
  voteState: EMPTY_VOTE_STATE,
  voteResolved: null,
  mrWhiteGuessResult: null,
  revealedRound: null,
  revealedRoles: [] as IUndercoverRole[],
  winner: null,
  departedPlayers: [] as IPlayer[],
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
  setRound: (round) => set({ round }),
  setMyRole: (myRole) => set({ myRole }),
  addEliminated: (playerId) => {
    if (get().eliminatedPlayerIds.includes(playerId)) return;
    set({ eliminatedPlayerIds: [...get().eliminatedPlayerIds, playerId] });
  },
  setEliminatedPlayerIds: (eliminatedPlayerIds) => set({ eliminatedPlayerIds }),
  setVoteState: (voteState) => set({ voteState }),
  clearVoteState: () => set({ voteState: EMPTY_VOTE_STATE }),
  setVoteResolved: (voteResolved) => set({ voteResolved }),
  setMrWhiteGuessResult: (mrWhiteGuessResult) => set({ mrWhiteGuessResult }),
  setRoundEnded: ({ round, roles, winner, scores, departedPlayers }) =>
    set({
      revealedRound: round,
      revealedRoles: roles,
      winner,
      scores,
      departedPlayers,
    }),
  setError: (errorMessage) => set({ errorMessage }),
  removeDeparted: (playerId) => {
    set({ players: get().players.filter((p) => p.id !== playerId) });
    get().addEliminated(playerId);
  },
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

  resetRound: () => set({ ...initialRoundState }),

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

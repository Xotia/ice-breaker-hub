// Store Zustand : état de la partie Blind Test en cours.
//
// Séparé de l'identité joueur (AuthContext). Le serveur fait autorité : le
// store reflète ce qu'il reçoit. `state` est l'état complet envoyé à chaque
// changement ; rien n'y est secret.

import { create } from 'zustand';
import type {
  IBlindTestGameEnded,
  IBlindTestState,
  IPlayer,
  ISession,
} from '@blind-test/shared';

interface GameStore {
  session: ISession | null;
  players: IPlayer[];
  isHost: boolean;
  state: IBlindTestState | null;
  gameEnded: IBlindTestGameEnded | null;
  hostNotice: boolean;
  /** Le joueur vient de devenir animateur (départ ou « Devenir animateur »). */
  animatorNotice: boolean;
  errorMessage: string | null;

  setSession: (session: ISession | null) => void;
  setPlayers: (players: IPlayer[]) => void;
  setIsHost: (isHost: boolean) => void;
  setState: (state: IBlindTestState, myPlayerId: string | null) => void;
  setError: (message: string | null) => void;
  removeDeparted: (playerId: string) => void;
  applyHostChange: (hostPlayerId: string, myPlayerId: string | null) => void;
  setGameEnded: (gameEnded: IBlindTestGameEnded) => void;
  setHostNotice: (hostNotice: boolean) => void;
  setAnimatorNotice: (animatorNotice: boolean) => void;
  reset: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  session: null,
  players: [],
  isHost: false,
  state: null,
  gameEnded: null,
  hostNotice: false,
  animatorNotice: false,
  errorMessage: null,

  setSession: (session) => set({ session }),
  setPlayers: (players) => set({ players }),
  setIsHost: (isHost) => set({ isHost }),
  setState: (state, myPlayerId) => {
    const previous = get().state;
    // Avis seulement si le rôle change en cours de route (pas à l'arrivée du créateur).
    const becameAnimator =
      previous !== null &&
      previous.animatorId !== myPlayerId &&
      state.animatorId === myPlayerId;
    set({
      state,
      animatorNotice: becameAnimator ? true : get().animatorNotice,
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
  setAnimatorNotice: (animatorNotice) => set({ animatorNotice }),

  reset: () =>
    set({
      session: null,
      players: [],
      isHost: false,
      state: null,
      gameEnded: null,
      hostNotice: false,
      animatorNotice: false,
      errorMessage: null,
    }),
}));

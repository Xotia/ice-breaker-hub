// Centralise TOUS les listeners WebSocket de Blind Test (lobby + jeu). Chaque
// événement met à jour le store ; `socket.off` au démontage évite les doublons.

import { useEffect } from 'react';
import {
  BlindTestEvents,
  type IBlindTestGameEnded,
  type IBlindTestState,
  type IPlayer,
  type ISession,
} from '@blind-test/shared';
import { useAuth } from '../../../hub/AuthContext';
import { socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';

interface GameStateSyncPayload {
  session: ISession;
  players: IPlayer[];
  isHost: boolean;
}

export function useSocketEvents(): void {
  const { playerId } = useAuth();

  useEffect(() => {
    const store = useGameStore.getState;
    const offs: (() => void)[] = [];
    function on<T>(event: BlindTestEvents, handler: (payload: T) => void) {
      socket.on(event, handler);
      offs.push(() => socket.off(event, handler));
    }

    on(BlindTestEvents.GAME_STATE_SYNC, (p: GameStateSyncPayload) => {
      store().setSession(p.session);
      store().setPlayers(p.players);
      store().setIsHost(p.isHost);
    });
    on(BlindTestEvents.PLAYER_JOINED, (p: { players: IPlayer[] }) =>
      store().setPlayers(p.players),
    );
    on(BlindTestEvents.PLAYERS_UPDATED, (p: { players: IPlayer[] }) =>
      store().setPlayers(p.players),
    );
    // Départ définitif ; une simple coupure arrive par `PLAYERS_UPDATED`.
    on(BlindTestEvents.PLAYER_LEFT, (p: { playerId: string }) =>
      store().removeDeparted(p.playerId),
    );
    on(BlindTestEvents.HOST_CHANGED, (p: { hostPlayerId: string }) =>
      store().applyHostChange(p.hostPlayerId, playerId),
    );
    on(BlindTestEvents.GAME_ENDED, (p: IBlindTestGameEnded) =>
      store().setGameEnded(p),
    );
    on(BlindTestEvents.STATE_UPDATED, (p: IBlindTestState) =>
      store().setState(p, playerId),
    );
    on(BlindTestEvents.ERROR, (p: { message: string }) =>
      store().setError(p.message),
    );

    return () => offs.forEach((off) => off());
  }, [playerId]);
}

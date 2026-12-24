// Centralise TOUS les listeners WebSocket de Rank King (lobby + jeu). Chaque
// événement met à jour le store ; `socket.off` au démontage évite les doublons.

import { useEffect } from 'react';
import {
  RankKingEvents,
  type IPlayer,
  type IRankKingGameEnded,
  type IRankKingRankedPlayer,
  type IRankKingRoundEnded,
  type IRankKingRoundView,
  type ISession,
  type RankKingPhase,
} from '@rank-king/shared';
import { playDing } from '../../../lib/chrono';
import { DING_MAX_LATE_MS, msLeft } from '../../../lib/deadline';
import { useAuth } from '../../../hub/AuthContext';
import { socket } from '../services/socket';
import { useGameStore, type RankKingConfig } from '../store/gameStore';

interface GameStateSyncPayload {
  session: ISession;
  players: IPlayer[];
  isHost: boolean;
}
interface PhaseChangedPayload {
  phase: RankKingPhase;
  ranking: IRankKingRankedPlayer[] | null;
  options: string[] | null;
  voteRemainingMs: number | null;
}

export function useSocketEvents(): void {
  const { playerId } = useAuth();

  useEffect(() => {
    const store = useGameStore.getState;
    const offs: (() => void)[] = [];
    function on<T>(event: RankKingEvents, handler: (payload: T) => void) {
      socket.on(event, handler);
      offs.push(() => socket.off(event, handler));
    }

    on(RankKingEvents.GAME_STATE_SYNC, (p: GameStateSyncPayload) => {
      store().setSession(p.session);
      store().setPlayers(p.players);
      store().setIsHost(p.isHost);
    });
    on(RankKingEvents.PLAYER_JOINED, (p: { players: IPlayer[] }) =>
      store().setPlayers(p.players),
    );
    on(RankKingEvents.PLAYERS_UPDATED, (p: { players: IPlayer[] }) =>
      store().setPlayers(p.players),
    );
    // Départ définitif ; une simple coupure arrive par `PLAYERS_UPDATED`.
    on(RankKingEvents.PLAYER_LEFT, (p: { playerId: string }) =>
      store().removeDeparted(p.playerId),
    );
    on(RankKingEvents.HOST_CHANGED, (p: { hostPlayerId: string }) =>
      store().applyHostChange(p.hostPlayerId, playerId),
    );
    on(RankKingEvents.GAME_ENDED, (p: IRankKingGameEnded) =>
      store().setGameEnded(p),
    );
    on(RankKingEvents.CONFIG_UPDATED, (p: RankKingConfig) =>
      store().setConfig(p),
    );
    on(
      RankKingEvents.ROUND_STARTED,
      (p: { round: IRankKingRoundView; players: IPlayer[] }) =>
        store().startRound(p.round, p.players),
    );
    on(RankKingEvents.YOUR_THEME, (p: { roundId: string; theme: string }) =>
      store().setTheme(p.roundId, p.theme),
    );
    on(RankKingEvents.PHASE_CHANGED, (p: PhaseChangedPayload) =>
      store().changePhase(p),
    );
    on(RankKingEvents.VOTE_UPDATE, (p: { hasVoted: string[] }) =>
      store().setHasVoted(p.hasVoted),
    );
    on(RankKingEvents.ROUND_ENDED, (p: IRankKingRoundEnded) => {
      const { isHost, deadline } = store();
      // Son de fin : sur le téléphone de l'hôte, et si le temps s'est écoulé.
      if (p.timeUp && isHost && deadline && msLeft(deadline) > -DING_MAX_LATE_MS) {
        playDing();
      }
      store().endRound(p);
    });
    on(RankKingEvents.ERROR, (p: { message: string }) =>
      store().setError(p.message),
    );

    return () => offs.forEach((off) => off());
  }, [playerId]);
}

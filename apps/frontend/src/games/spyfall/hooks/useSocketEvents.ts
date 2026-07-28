// Centralise TOUS les listeners WebSocket du jeu Spyfall.
//
// À monter une seule fois (typiquement dans un layout qui englobe lobby + jeu).
// Chaque événement reçu met à jour le store Zustand ; le nettoyage (`socket.off`)
// est effectué au démontage pour éviter les doublons de listeners.

import { useEffect } from 'react';
import {
  SpyfallEvents,
  SpyfallPhase,
  type IPlayer,
  type ISession,
  type ISpyfallRole,
  type ISpyfallRound,
  type ISpyfallScore,
} from '@spyfall/shared';
import { socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';

// --- Formes des payloads reçus (S→C) ---
interface GameStateSyncPayload {
  session: ISession;
  players: IPlayer[];
  isHost: boolean;
}
interface PlayerJoinedPayload {
  player: IPlayer;
  players: IPlayer[];
}
interface PlayerLeftPayload {
  playerId: string;
}
interface RoundStartedPayload {
  round: ISpyfallRound;
  players: IPlayer[];
}
interface PhaseChangedPayload {
  phase: SpyfallPhase;
  phaseEndsAt: string | null;
}
interface VoteUpdatePayload {
  votesCount: number;
  hasVoted: string[];
}
interface VoteResolvedPayload {
  accusedPlayerId: string | null;
  wasImposter: boolean;
  scores: ISpyfallScore[];
}
interface RoundEndedPayload {
  round: ISpyfallRound;
  roles: ISpyfallRole[];
  scores: ISpyfallScore[];
}

export function useSocketEvents(): void {
  useEffect(() => {
    const store = useGameStore.getState;

    const onGameStateSync = ({ session, players, isHost }: GameStateSyncPayload) => {
      store().setSession(session);
      store().setPlayers(players);
      store().setIsHost(isHost);
    };

    const onPlayerJoined = ({ players }: PlayerJoinedPayload) => {
      store().setPlayers(players);
    };

    const onPlayerLeft = ({ playerId }: PlayerLeftPayload) => {
      store().setPlayers(store().players.filter((p) => p.id !== playerId));
    };

    const onRoundStarted = ({ round, players }: RoundStartedPayload) => {
      store().setRound(round);
      store().setPlayers(players);
      // Nouvelle manche : purge des résidus de la manche précédente. Le rôle est
      // remis à null en attendant le `your-role` privé (évite d'afficher l'ancien
      // rôle une fraction de seconde).
      store().setMyRole(null);
      store().setVoteState({ votesCount: 0, hasVoted: [] });
      store().setVoteResult(null);
      store().setRevealedRoles([]);
    };

    const onYourRole = (role: ISpyfallRole) => {
      store().setMyRole(role);
    };

    const onPhaseChanged = ({ phase, phaseEndsAt }: PhaseChangedPayload) => {
      const round = store().round;
      if (round) {
        store().setRound({ ...round, phase, phaseEndsAt });
      }
    };

    const onTimerEnded = () => {
      // Le serveur enchaîne avec un `phase-changed` (VOTE) ; rien à faire ici,
      // le listener est conservé pour d'éventuels feedbacks UI (son, toast).
    };

    const onVoteUpdate = ({ votesCount, hasVoted }: VoteUpdatePayload) => {
      store().setVoteState({ votesCount, hasVoted });
    };

    const onVoteResolved = ({ accusedPlayerId, wasImposter, scores }: VoteResolvedPayload) => {
      store().setVoteResult({ accusedPlayerId, wasImposter });
      store().setScores(scores);
      const round = store().round;
      if (round) {
        store().setRound({ ...round, accusedPlayerId, phase: SpyfallPhase.BONUS_GUESS });
      }
    };

    const onRoundEnded = ({ round, roles, scores }: RoundEndedPayload) => {
      store().setRound(round);
      store().setRevealedRoles(roles);
      store().setScores(scores);
    };

    const onError = ({ message }: { message: string }) => {
      store().setError(message);
    };

    socket.on(SpyfallEvents.GAME_STATE_SYNC, onGameStateSync);
    socket.on(SpyfallEvents.PLAYER_JOINED, onPlayerJoined);
    socket.on(SpyfallEvents.PLAYER_LEFT, onPlayerLeft);
    socket.on(SpyfallEvents.ROUND_STARTED, onRoundStarted);
    socket.on(SpyfallEvents.YOUR_ROLE, onYourRole);
    socket.on(SpyfallEvents.PHASE_CHANGED, onPhaseChanged);
    socket.on(SpyfallEvents.TIMER_ENDED, onTimerEnded);
    socket.on(SpyfallEvents.VOTE_UPDATE, onVoteUpdate);
    socket.on(SpyfallEvents.VOTE_RESOLVED, onVoteResolved);
    socket.on(SpyfallEvents.ROUND_ENDED, onRoundEnded);
    socket.on(SpyfallEvents.ERROR, onError);

    return () => {
      socket.off(SpyfallEvents.GAME_STATE_SYNC, onGameStateSync);
      socket.off(SpyfallEvents.PLAYER_JOINED, onPlayerJoined);
      socket.off(SpyfallEvents.PLAYER_LEFT, onPlayerLeft);
      socket.off(SpyfallEvents.ROUND_STARTED, onRoundStarted);
      socket.off(SpyfallEvents.YOUR_ROLE, onYourRole);
      socket.off(SpyfallEvents.PHASE_CHANGED, onPhaseChanged);
      socket.off(SpyfallEvents.TIMER_ENDED, onTimerEnded);
      socket.off(SpyfallEvents.VOTE_UPDATE, onVoteUpdate);
      socket.off(SpyfallEvents.VOTE_RESOLVED, onVoteResolved);
      socket.off(SpyfallEvents.ROUND_ENDED, onRoundEnded);
      socket.off(SpyfallEvents.ERROR, onError);
    };
  }, []);
}

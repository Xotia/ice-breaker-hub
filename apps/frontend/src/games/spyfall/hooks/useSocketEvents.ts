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
  type ISpyfallConfig,
  type ISpyfallGameEnded,
  type ISpyfallRole,
  type ISpyfallRound,
  type ISpyfallScore,
} from '@spyfall/shared';
import { playDing } from '../../../lib/chrono';
import { DING_MAX_LATE_MS, msLeft } from '../../../lib/deadline';
import { useAuth } from '../../../hub/AuthContext';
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
interface PlayersUpdatedPayload {
  players: IPlayer[];
}
interface HostChangedPayload {
  hostPlayerId: string;
}
interface RoundStartedPayload {
  round: ISpyfallRound;
  players: IPlayer[];
}
interface PhaseChangedPayload {
  phase: SpyfallPhase;
  phaseRemainingMs: number | null;
  /** Le chrono vient de s'écouler. */
  timeUp?: boolean;
  /** Présents quand la discussion reprend après un vote. */
  notice?: string | null;
  eliminatedIds?: string[];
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
  departedPlayers: IPlayer[];
}

export function useSocketEvents(): void {
  const { playerId: myPlayerId } = useAuth();

  useEffect(() => {
    const store = useGameStore.getState;

    const onGameStateSync = ({ session, players, isHost }: GameStateSyncPayload) => {
      store().setSession(session);
      store().setPlayers(players);
      store().setIsHost(isHost);
    };

    const onConfigUpdated = ({ discussionMinutes, rule }: ISpyfallConfig) => {
      store().setDiscussionMinutes(discussionMinutes);
      store().setRule(rule);
    };

    const onPlayerJoined = ({ players }: PlayerJoinedPayload) => {
      store().setPlayers(players);
    };

    // Départ définitif. Une simple coupure arrive par `PLAYERS_UPDATED` : le
    // joueur reste alors dans la liste.
    const onPlayerLeft = ({ playerId }: PlayerLeftPayload) => {
      store().removeDeparted(playerId);
    };

    const onPlayersUpdated = ({ players }: PlayersUpdatedPayload) => {
      store().setPlayers(players);
    };

    const onHostChanged = ({ hostPlayerId }: HostChangedPayload) => {
      store().applyHostChange(hostPlayerId, myPlayerId);
    };

    const onGameEnded = (payload: ISpyfallGameEnded) => {
      store().setGameEnded(payload);
    };

    const onRoundStarted = ({ round, players }: RoundStartedPayload) => {
      store().setRound(round);
      store().setRemaining(round.phaseRemainingMs);
      store().setPlayers(players);
      // Nouvelle manche : purge des résidus de la manche précédente. Le rôle est
      // remis à null en attendant le `your-role` privé (évite d'afficher l'ancien
      // rôle une fraction de seconde).
      store().setMyRole(null);
      store().setVoteState({ votesCount: 0, hasVoted: [] });
      store().setVoteResult(null);
      store().setRevealedRoles([]);
      store().setDepartedPlayers([]);
    };

    const onYourRole = (role: ISpyfallRole) => {
      store().setMyRole(role);
    };

    const onPhaseChanged = ({ timeUp, ...change }: PhaseChangedPayload) => {
      const { isHost, deadline } = store();
      // Son de fin : sur le téléphone de l'hôte, et si le temps s'est écoulé.
      if (timeUp && isHost && deadline && msLeft(deadline) > -DING_MAX_LATE_MS) {
        playDing();
      }
      store().setRemaining(change.phaseRemainingMs);
      const round = store().round;
      if (round) {
        store().setRound({ ...round, ...change });
      }
      // Discussion reprise : les votes précédents sont effacés.
      if (change.notice) {
        store().setVoteState({ votesCount: 0, hasVoted: [] });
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
      // Imposteur non désigné : pas de devinette, `round-ended` suit et pose les
      // résultats. Passer par BONUS_GUESS l'afficherait à tort un instant.
      if (round && wasImposter) {
        store().setRound({ ...round, accusedPlayerId, phase: SpyfallPhase.BONUS_GUESS });
      }
    };

    const onRoundEnded = ({ round, roles, scores, departedPlayers }: RoundEndedPayload) => {
      store().setRound(round);
      store().setRemaining(null);
      store().setRevealedRoles(roles);
      store().setScores(scores);
      store().setDepartedPlayers(departedPlayers ?? []);
    };

    const onError = ({ message }: { message: string }) => {
      store().setError(message);
    };

    socket.on(SpyfallEvents.GAME_STATE_SYNC, onGameStateSync);
    socket.on(SpyfallEvents.CONFIG_UPDATED, onConfigUpdated);
    socket.on(SpyfallEvents.PLAYER_JOINED, onPlayerJoined);
    socket.on(SpyfallEvents.PLAYER_LEFT, onPlayerLeft);
    socket.on(SpyfallEvents.PLAYERS_UPDATED, onPlayersUpdated);
    socket.on(SpyfallEvents.HOST_CHANGED, onHostChanged);
    socket.on(SpyfallEvents.GAME_ENDED, onGameEnded);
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
      socket.off(SpyfallEvents.CONFIG_UPDATED, onConfigUpdated);
      socket.off(SpyfallEvents.PLAYER_JOINED, onPlayerJoined);
      socket.off(SpyfallEvents.PLAYER_LEFT, onPlayerLeft);
      socket.off(SpyfallEvents.PLAYERS_UPDATED, onPlayersUpdated);
      socket.off(SpyfallEvents.HOST_CHANGED, onHostChanged);
      socket.off(SpyfallEvents.GAME_ENDED, onGameEnded);
      socket.off(SpyfallEvents.ROUND_STARTED, onRoundStarted);
      socket.off(SpyfallEvents.YOUR_ROLE, onYourRole);
      socket.off(SpyfallEvents.PHASE_CHANGED, onPhaseChanged);
      socket.off(SpyfallEvents.TIMER_ENDED, onTimerEnded);
      socket.off(SpyfallEvents.VOTE_UPDATE, onVoteUpdate);
      socket.off(SpyfallEvents.VOTE_RESOLVED, onVoteResolved);
      socket.off(SpyfallEvents.ROUND_ENDED, onRoundEnded);
      socket.off(SpyfallEvents.ERROR, onError);
    };
  }, [myPlayerId]);
}

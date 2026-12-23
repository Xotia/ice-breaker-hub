// Centralise TOUS les listeners WebSocket du jeu Undercover.
//
// À monter une seule fois par page (lobby + jeu). Chaque événement reçu met à
// jour le store Zustand ; le nettoyage (`socket.off`) est effectué au
// démontage pour éviter les doublons de listeners (même pattern que Spyfall).

import { useEffect } from 'react';
import {
  UndercoverEvents,
  UndercoverPhase,
  type IPlayer,
  type ISession,
  type IUndercoverGameEnded,
  type IUndercoverRole,
  type IUndercoverRound,
  type IUndercoverScore,
  type UndercoverWinner,
} from '@undercover/shared';
import { useAuth } from '../../../hub/AuthContext';
import { socket } from '../services/socket';
import { useGameStore, type RevealedRound } from '../store/gameStore';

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
interface ConfigUpdatedPayload {
  undercoverCount: number;
  mrWhiteEnabled: boolean;
}
interface RoundStartedPayload {
  round: IUndercoverRound;
  players: IPlayer[];
  eliminatedPlayerIds: string[];
}
interface PhaseChangedPayload {
  phase: UndercoverPhase;
  currentTurnNumber: number;
}
interface VoteUpdatePayload {
  votesCount: number;
  hasVoted: string[];
}
interface VoteResolvedPayload {
  eliminatedPlayerId: string | null;
  roleOfEliminated: string | null;
  tie: boolean;
}
interface MrWhiteGuessResultPayload {
  playerId: string;
  correct: boolean;
  guessedWord: string;
}
interface RoundEndedPayload {
  round: RevealedRound;
  roles: IUndercoverRole[];
  winner: UndercoverWinner | null;
  scores: IUndercoverScore[];
  departedPlayers: IPlayer[];
}

export function useSocketEvents(): void {
  const { playerId } = useAuth();

  useEffect(() => {
    const store = useGameStore.getState;

    const onGameStateSync = ({
      session,
      players,
      isHost,
    }: GameStateSyncPayload) => {
      store().setSession(session);
      store().setPlayers(players);
      store().setIsHost(isHost);
    };

    const onPlayerJoined = ({ players }: PlayerJoinedPayload) => {
      store().setPlayers(players);
    };

    // Départ définitif. Une simple coupure arrive par `PLAYERS_UPDATED` : le
    // joueur reste alors dans la liste.
    const onPlayerLeft = ({ playerId: leftId }: PlayerLeftPayload) => {
      store().removeDeparted(leftId);
    };

    const onPlayersUpdated = ({ players }: PlayersUpdatedPayload) => {
      store().setPlayers(players);
    };

    const onHostChanged = ({ hostPlayerId }: HostChangedPayload) => {
      store().applyHostChange(hostPlayerId, playerId);
    };

    const onGameEnded = (payload: IUndercoverGameEnded) => {
      store().setGameEnded(payload);
    };

    const onConfigUpdated = ({
      undercoverCount,
      mrWhiteEnabled,
    }: ConfigUpdatedPayload) => {
      store().setConfig({ undercoverCount, mrWhiteEnabled });
    };

    const onRoundStarted = ({
      round,
      players,
      eliminatedPlayerIds,
    }: RoundStartedPayload) => {
      // Nouvelle manche : purge complète des résidus de la manche précédente
      // (rôle, éliminations accumulées, vote, révélation) avant
      // de poser la nouvelle manche.
      store().resetRound();
      store().setRound(round);
      store().setPlayers(players);
      // Statut cumulé d'élimination : vide au lancement normal d'une manche,
      // potentiellement non-vide lors d'une resynchronisation en cours de
      // manche (reconnexion/rechargement après 1+ élimination déjà résolue).
      store().setEliminatedPlayerIds(eliminatedPlayerIds);
    };

    const onYourRole = (role: IUndercoverRole) => {
      store().setMyRole(role);
    };

    const onPhaseChanged = ({
      phase,
      currentTurnNumber,
    }: PhaseChangedPayload) => {
      const round = store().round;
      if (round) {
        store().setRound({ ...round, phase, currentTurnNumber });
      }
      if (phase === UndercoverPhase.DESCRIPTION) {
        // Nouveau tour d'indices : purge la progression de vote (le prochain
        // VOTE repart de zéro).
        store().clearVoteState();
      } else if (phase !== UndercoverPhase.VOTE) {
        // MRWHITE_GUESS / ROUND_RESULTS : le vote de ce tour est clos.
        store().clearVoteState();
      }
    };

    const onVoteUpdate = ({ votesCount, hasVoted }: VoteUpdatePayload) => {
      store().setVoteState({ votesCount, hasVoted });
    };

    const onVoteResolved = (payload: VoteResolvedPayload) => {
      store().setVoteResolved(payload);
      if (payload.eliminatedPlayerId) {
        store().addEliminated(payload.eliminatedPlayerId);
        const myRole = store().myRole;
        if (myRole && myRole.playerId === payload.eliminatedPlayerId) {
          store().setMyRole({ ...myRole, eliminated: true });
        }
      }
    };

    const onMrWhiteGuessResult = ({
      guessedWord,
      correct,
    }: MrWhiteGuessResultPayload) => {
      const round = store().round;
      if (round) {
        store().setRound({ ...round, mrWhiteGuess: { guessedWord, correct } });
      }
    };

    const onRoundEnded = (payload: RoundEndedPayload) => {
      store().setRoundEnded(payload);
      store().setRound(payload.round);
    };

    const onError = ({ message }: { message: string }) => {
      store().setError(message);
    };

    socket.on(UndercoverEvents.GAME_STATE_SYNC, onGameStateSync);
    socket.on(UndercoverEvents.PLAYER_JOINED, onPlayerJoined);
    socket.on(UndercoverEvents.PLAYER_LEFT, onPlayerLeft);
    socket.on(UndercoverEvents.PLAYERS_UPDATED, onPlayersUpdated);
    socket.on(UndercoverEvents.HOST_CHANGED, onHostChanged);
    socket.on(UndercoverEvents.GAME_ENDED, onGameEnded);
    socket.on(UndercoverEvents.CONFIG_UPDATED, onConfigUpdated);
    socket.on(UndercoverEvents.ROUND_STARTED, onRoundStarted);
    socket.on(UndercoverEvents.YOUR_ROLE, onYourRole);
    socket.on(UndercoverEvents.PHASE_CHANGED, onPhaseChanged);
    socket.on(UndercoverEvents.VOTE_UPDATE, onVoteUpdate);
    socket.on(UndercoverEvents.VOTE_RESOLVED, onVoteResolved);
    socket.on(UndercoverEvents.MRWHITE_GUESS_RESULT, onMrWhiteGuessResult);
    socket.on(UndercoverEvents.ROUND_ENDED, onRoundEnded);
    socket.on(UndercoverEvents.ERROR, onError);

    return () => {
      socket.off(UndercoverEvents.GAME_STATE_SYNC, onGameStateSync);
      socket.off(UndercoverEvents.PLAYER_JOINED, onPlayerJoined);
      socket.off(UndercoverEvents.PLAYER_LEFT, onPlayerLeft);
      socket.off(UndercoverEvents.PLAYERS_UPDATED, onPlayersUpdated);
      socket.off(UndercoverEvents.HOST_CHANGED, onHostChanged);
      socket.off(UndercoverEvents.GAME_ENDED, onGameEnded);
      socket.off(UndercoverEvents.CONFIG_UPDATED, onConfigUpdated);
      socket.off(UndercoverEvents.ROUND_STARTED, onRoundStarted);
      socket.off(UndercoverEvents.YOUR_ROLE, onYourRole);
      socket.off(UndercoverEvents.PHASE_CHANGED, onPhaseChanged);
      socket.off(UndercoverEvents.VOTE_UPDATE, onVoteUpdate);
      socket.off(UndercoverEvents.VOTE_RESOLVED, onVoteResolved);
      socket.off(UndercoverEvents.MRWHITE_GUESS_RESULT, onMrWhiteGuessResult);
      socket.off(UndercoverEvents.ROUND_ENDED, onRoundEnded);
      socket.off(UndercoverEvents.ERROR, onError);
    };
  }, [playerId]);
}

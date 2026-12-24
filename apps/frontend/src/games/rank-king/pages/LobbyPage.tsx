// Salle d'attente Rank King : code partageable, joueurs en temps réel,
// nombre de manches (hôte). Tous partent vers la page de jeu dès que la
// première manche démarre (`round-started`).

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { RankKingEvents } from '@rank-king/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import InvitePanel from '../../../hub/InvitePanel';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import PlayerList from '../components/PlayerList';
import ConfigForm from '../components/ConfigForm';
import TimerSetting from '../components/TimerSetting';
import { useUnlockAudio } from '../../../lib/useCountdown';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';
import { MAX_PLAYERS, MIN_PLAYERS, canStart, defaultRoundCount } from '../lib/config';
import GameTitle from '../../../hub/GameTitle';

export default function LobbyPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const round = useGameStore((s) => s.round);
  const config = useGameStore((s) => s.config);
  const gameEnded = useGameStore((s) => s.gameEnded);
  const hostNotice = useGameStore((s) => s.hostNotice);

  useSocketEvents();
  useUnlockAudio();

  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/rank-king');
      return;
    }
    connection.enter(playerId, sessionId);
    // Pas de déconnexion au démontage : la connexion continue sur la page de jeu.
  }, [playerId, sessionId, navigate]);

  useEffect(() => {
    if (round && sessionId) {
      navigate(`/rank-king/session/${sessionId}/game`);
    }
  }, [round, sessionId, navigate]);

  function handleStart() {
    if (!sessionId) return;
    socket.emit(RankKingEvents.START_GAME, { sessionId });
  }

  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/rank-king');
  }

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  const startable = canStart(players.length);
  const rounds = config.roundsSetting ?? defaultRoundCount(players.length);

  return (
    <main className="page">
      {sessionId && (
        <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={handleLeft} />
      )}
      <ConnectionOverlay connection={connection} />
      <ErrorBanner />
      <HostChangeNotice
        visible={hostNotice}
        onDismiss={() => useGameStore.getState().setHostNotice(false)}
      />
      <GameTitle game="rank-king">👑 Rank King</GameTitle>
      <p className="tagline">Salle d'attente</p>

      {sessionId && <InvitePanel gamePath="/rank-king" code={sessionId} />}

      <section className="card">
        <span className="field-label">Joueurs ({players.length})</span>
        <PlayerList players={players} currentPlayerId={playerId} />
      </section>

      <TimerSetting seconds={config.voteSeconds} isHost={isHost} />

      {isHost ? (
        <>
          {sessionId && (
            <ConfigForm
              sessionId={sessionId}
              config={config}
              playerCount={players.length}
            />
          )}
          <section className="card">
            <button
              className="btn btn-primary"
              onClick={handleStart}
              disabled={!startable}
            >
              Lancer la partie
            </button>
            {!startable && (
              <p className="hint">
                Rank King se joue de {MIN_PLAYERS} à {MAX_PLAYERS} joueurs.
              </p>
            )}
          </section>
        </>
      ) : (
        <section className="card">
          <span className="field-label">Configuration</span>
          <p className="hint">
            {rounds} manche{rounds > 1 ? 's' : ''}
            {config.roundsSetting === null ? ' (automatique)' : ''}
          </p>
        </section>
      )}

      <div className="lobby-footer">
        {!isHost && (
          <p className="hint">En attente que l'hôte lance la partie…</p>
        )}
        {sessionId && isHost && (
          <EndGameControl connection={connection} sessionId={sessionId} />
        )}
      </div>
    </main>
  );
}

// Salle d'attente Undercover.
//
// - Connecte le socket et rejoint la room (`join-session`).
// - Affiche le code partageable, la liste des joueurs (temps réel) et, pour
//   l'hôte, le formulaire de config (nombre d'Undercover, Mr. White).
// - Tous les joueurs sont redirigés vers la page de jeu dès que la manche
//   démarre (`round-started`).

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { UndercoverEvents } from '@undercover/shared';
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
import { isConfigValid } from '../lib/config';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';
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

  // Branche tous les listeners WebSocket (met à jour le store).
  useSocketEvents();

  // Connexion + jointure de la room. Sans identité, retour à l'accueil.
  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/undercover');
      return;
    }
    connection.enter(playerId, sessionId);
    // Pas de déconnexion au démontage : la connexion doit persister jusqu'à la
    // page de jeu. Elle est fermée par « Quitter la partie » ou « Retour à l'accueil ».
  }, [playerId, sessionId, navigate]);

  // La manche a démarré (round posé par `round-started`) → page de jeu.
  useEffect(() => {
    if (round && sessionId) {
      navigate(`/undercover/session/${sessionId}/game`);
    }
  }, [round, sessionId, navigate]);

  function handleStart() {
    if (!sessionId) return;
    socket.emit(UndercoverEvents.START_GAME, { sessionId });
  }

  /** Départ enregistré côté serveur : on quitte la connexion et on revient à l'accueil. */
  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/undercover');
  }

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  const canStart = isConfigValid(config, players.length);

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
      <GameTitle game="undercover">🕵️ Undercover</GameTitle>
      <p className="tagline">Salle d'attente</p>

      {sessionId && <InvitePanel gamePath="/undercover" code={sessionId} />}

      <section className="card">
        <span className="field-label">Joueurs ({players.length})</span>
        <PlayerList players={players} currentPlayerId={playerId} />
      </section>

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
              disabled={!canStart}
            >
              Lancer la partie
            </button>
            {!canStart && (
              <p className="hint">
                Configuration invalide : ajustez le nombre de joueurs ou
                d'infiltrés ci-dessus.
              </p>
            )}
          </section>
        </>
      ) : (
        <section className="card">
          <span className="field-label">Configuration</span>
          <p className="hint">
            {config.undercoverCount} Undercover
            {config.mrWhiteEnabled ? ' + Mr. White' : ''}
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

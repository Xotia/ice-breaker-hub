// Salle d'attente Spyfall.
//
// - Connecte le socket et rejoint la room (`join-session`).
// - Affiche le code partageable et la liste des joueurs (temps réel).
// - L'hôte peut lancer la partie (≥ 3 joueurs) ; tous les joueurs sont
//   redirigés vers la page de jeu dès que la manche démarre (`round-started`).

import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SpyfallEvents } from '@spyfall/shared';
import { useAuth } from '../../../hub/AuthContext';
import { connection, socket } from '../services/socket';
import ConnectionOverlay from '../../../hub/ConnectionOverlay';
import { EndGameControl, LeaveGameDoor } from '../../../hub/GameExitControls';
import HostChangeNotice from '../../../hub/HostChangeNotice';
import InvitePanel from '../../../hub/InvitePanel';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import PlayerList from '../components/PlayerList';
import TimerSetting from '../components/TimerSetting';
import RuleSetting from '../components/RuleSetting';
import { useUnlockAudio } from '../../../lib/useCountdown';
import ErrorBanner from '../components/ErrorBanner';
import GameEndedScreen from '../components/GameEndedScreen';
import GameTitle from '../../../hub/GameTitle';

const MIN_PLAYERS = 3;

export default function LobbyPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const discussionMinutes = useGameStore((s) => s.discussionMinutes);
  const rule = useGameStore((s) => s.rule);
  const round = useGameStore((s) => s.round);
  const gameEnded = useGameStore((s) => s.gameEnded);
  const hostNotice = useGameStore((s) => s.hostNotice);

  // Branche tous les listeners WebSocket (met à jour le store).
  useSocketEvents();
  useUnlockAudio();

  // Connexion + jointure de la room. Sans identité, retour à l'accueil.
  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/spyfall');
      return;
    }
    connection.enter(playerId, sessionId);
    // Pas de déconnexion au démontage : la connexion doit persister jusqu'à la
    // page de jeu. Elle est fermée par « Quitter la partie » ou « Retour à l'accueil ».
  }, [playerId, sessionId, navigate]);

  // La manche a démarré (round posé par `round-started`) → page de jeu.
  useEffect(() => {
    if (round && sessionId) {
      navigate(`/spyfall/session/${sessionId}/game`);
    }
  }, [round, sessionId, navigate]);

  function handleStart() {
    if (!sessionId) return;
    socket.emit(SpyfallEvents.START_GAME, { sessionId });
  }

  /** Départ enregistré côté serveur : on quitte la connexion et on revient à l'accueil. */
  function handleLeft() {
    connection.leave();
    useGameStore.getState().reset();
    navigate('/spyfall');
  }

  if (gameEnded) {
    return <GameEndedScreen />;
  }

  const enoughPlayers = players.length >= MIN_PLAYERS;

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
      <GameTitle game="spyfall">🕵️ Spyfall</GameTitle>
      <p className="tagline">Salle d'attente</p>

      {sessionId && <InvitePanel gamePath="/spyfall" code={sessionId} />}

      <section className="card">
        <span className="field-label">
          Joueurs ({players.length})
        </span>
        <PlayerList players={players} currentPlayerId={playerId} />
      </section>

      <TimerSetting minutes={discussionMinutes} isHost={isHost} />
      <RuleSetting rule={rule} isHost={isHost} />

      {isHost ? (
        <section className="card">
          <button
            className="btn btn-primary"
            onClick={handleStart}
            disabled={!enoughPlayers}
          >
            Lancer la partie
          </button>
          {!enoughPlayers && (
            <p className="hint">
              Il faut au moins {MIN_PLAYERS} joueurs pour commencer.
            </p>
          )}
        </section>
      ) : null}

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

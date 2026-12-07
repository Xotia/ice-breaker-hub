// Salle d'attente Undercover.
//
// - Connecte le socket et rejoint la room (`join-session`).
// - Affiche le code partageable, la liste des joueurs (temps réel) et, pour
//   l'hôte, le formulaire de config (nombre d'Undercover, Mr. White).
// - Tous les joueurs sont redirigés vers la page de jeu dès que la manche
//   démarre (`round-started`).

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { UndercoverEvents } from '@undercover/shared';
import { useAuth } from '../../../hub/AuthContext';
import { socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import PlayerList from '../components/PlayerList';
import ConfigForm from '../components/ConfigForm';
import { isConfigValid } from '../lib/config';
import ErrorBanner from '../components/ErrorBanner';

export default function LobbyPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const round = useGameStore((s) => s.round);
  const config = useGameStore((s) => s.config);

  const [copied, setCopied] = useState(false);

  // Branche tous les listeners WebSocket (met à jour le store).
  useSocketEvents();

  // Connexion + jointure de la room. Sans identité, retour à l'accueil.
  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/undercover');
      return;
    }
    socket.connect();
    socket.emit(UndercoverEvents.JOIN_SESSION, { playerId, sessionId });
    // Pas de déconnexion au démontage : la connexion doit persister jusqu'à la
    // page de jeu. Elle est fermée explicitement via « Quitter ».
  }, [playerId, sessionId, navigate]);

  // La manche a démarré (round posé par `round-started`) → page de jeu.
  useEffect(() => {
    if (round && sessionId) {
      navigate(`/undercover/session/${sessionId}/game`);
    }
  }, [round, sessionId, navigate]);

  async function handleCopyCode() {
    if (!sessionId) return;
    try {
      await navigator.clipboard.writeText(sessionId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papier indisponible (contexte non sécurisé) : on ignore.
    }
  }

  function handleStart() {
    if (!sessionId) return;
    socket.emit(UndercoverEvents.START_GAME, { sessionId });
  }

  function handleLeave() {
    socket.disconnect();
    useGameStore.getState().reset();
    navigate('/undercover');
  }

  const canStart = isConfigValid(config, players.length);

  return (
    <main className="page">
      <ErrorBanner />
      <h1>Salle d'attente</h1>

      <section className="card">
        <span className="field-label">Code de la partie</span>
        <div className="code-row">
          <code className="session-code">{sessionId}</code>
          <button className="btn btn-small" onClick={handleCopyCode}>
            {copied ? '✓ Copié !' : 'Copier'}
          </button>
        </div>
        <p className="hint">Partagez ce code pour inviter d'autres joueurs.</p>
      </section>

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
        <button className="btn btn-ghost" onClick={handleLeave}>
          Quitter la partie
        </button>
      </div>
    </main>
  );
}

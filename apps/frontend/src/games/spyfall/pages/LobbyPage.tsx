// Salle d'attente Spyfall.
//
// - Connecte le socket et rejoint la room (`join-session`).
// - Affiche le code partageable et la liste des joueurs (temps réel).
// - L'hôte peut lancer la partie (≥ 3 joueurs) ; tous les joueurs sont
//   redirigés vers la page de jeu dès que la manche démarre (`round-started`).

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SpyfallEvents } from '@spyfall/shared';
import { useAuth } from '../../../hub/AuthContext';
import { socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';
import { useSocketEvents } from '../hooks/useSocketEvents';
import PlayerList from '../components/PlayerList';

const MIN_PLAYERS = 3;

export default function LobbyPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId } = useAuth();

  const players = useGameStore((s) => s.players);
  const isHost = useGameStore((s) => s.isHost);
  const round = useGameStore((s) => s.round);

  const [copied, setCopied] = useState(false);

  // Branche tous les listeners WebSocket (met à jour le store).
  useSocketEvents();

  // Connexion + jointure de la room. Sans identité, retour à l'accueil.
  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate('/spyfall');
      return;
    }
    socket.connect();
    socket.emit(SpyfallEvents.JOIN_SESSION, { playerId, sessionId });
    // Pas de déconnexion au démontage : la connexion doit persister jusqu'à la
    // page de jeu. Elle est fermée explicitement via « Quitter ».
  }, [playerId, sessionId, navigate]);

  // La manche a démarré (round posé par `round-started`) → page de jeu.
  useEffect(() => {
    if (round && sessionId) {
      navigate(`/spyfall/session/${sessionId}/game`);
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
    socket.emit(SpyfallEvents.START_GAME, { sessionId });
  }

  function handleLeave() {
    socket.disconnect();
    useGameStore.getState().reset();
    navigate('/spyfall');
  }

  const enoughPlayers = players.length >= MIN_PLAYERS;

  return (
    <main className="page">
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
        <span className="field-label">
          Joueurs ({players.length})
        </span>
        <PlayerList players={players} currentPlayerId={playerId} />
      </section>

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
        <button className="btn btn-ghost" onClick={handleLeave}>
          Quitter la partie
        </button>
      </div>
    </main>
  );
}

import { useParams } from "react-router-dom";
import { useAuth } from "../../../hub/AuthContext";
import { useGameStore } from "../store/gameStore";
import { useSocketEvents } from "../hooks/useSocketEvents";
import { connection, socket } from "../services/socket";
import ConnectionOverlay from "../../../hub/ConnectionOverlay";
import InvitePanel from "../../../hub/InvitePanel";
import PlayerAvatar from "../../../components/shared/PlayerAvatar";

export default function LobbyPage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isHost, playerId } = useAuth();
  const { players, nbCards } = useGameStore();
  const { setNbCards } = useGameStore();

  useSocketEvents(sessionId ?? null);

  function updateConfig(n: number) {
    if (!isHost || !sessionId || !playerId) return;
    setNbCards(n);
    socket.emit("update-config", { sessionId, playerId, nbCards: n });
  }

  function startGame() {
    if (!isHost || !sessionId || !playerId) return;
    socket.emit("game-start", { sessionId, playerId });
  }

  return (
    <div className="page lobby-page">
      <ConnectionOverlay connection={connection} />
      <h1>🎬 Fausse Culte</h1>
      {sessionId && <InvitePanel gamePath="/fauxculte" code={sessionId} />}

      <div className="card">
        <h2>Joueurs connectés ({players.length})</h2>
        <ul className="player-list">
          {players.map((p) => (
            <li key={p.id} className="player-item">
              <PlayerAvatar avatar={p.avatar} />
              <span className="player-pseudo">{p.pseudo}</span>
              {p.isHost && <span className="host-badge">🎮 Maître de jeu</span>}
              {p.id === playerId && <span className="you-badge">(toi)</span>}
            </li>
          ))}
        </ul>
      </div>

      {isHost && (
        <div className="card">
          <h2>⚙️ Configuration</h2>
          <label>
            Nombre de cartes (tours) : <strong>{nbCards}</strong>
          </label>
          <input
            type="range"
            min={5}
            max={30}
            value={nbCards}
            onChange={(e) => updateConfig(Number(e.target.value))}
          />
          <div className="range-labels">
            <span>5</span>
            <span>30</span>
          </div>

          <button
            className="btn btn-primary btn-large"
            onClick={startGame}
            disabled={players.length < 2}
          >
            {players.length < 2
              ? "⏳ En attente d'un autre joueur…"
              : "🚀 Démarrer la partie"}
          </button>
        </div>
      )}

      {!isHost && (
        <p className="waiting-msg">
          ⏳ En attente que le maître de jeu démarre la partie…
        </p>
      )}
    </div>
  );
}

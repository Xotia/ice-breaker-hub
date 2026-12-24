import { MAX_PLAYERS, MIN_PLAYERS, type Room } from "@when-i-dream/shared";
import { NightSetting } from "./NightSetting";
import { ConnectionStatus } from "./ConnectionStatus";
import { InvitePanel } from "./InvitePanel";
import { PlayerConnectionBadge } from "./PlayerConnectionBadge";

interface LobbyScreenProps {
  room: Room;
  isHost: boolean;
  error: string | null;
  onStart: () => void;
  onNightSeconds: (seconds: number) => void;
  onForceDrop: (playerId: string) => void;
}

export function LobbyScreen({
  room,
  isHost,
  error,
  onStart,
  onNightSeconds,
  onForceDrop,
}: LobbyScreenProps) {
  const playerCount = room.players.length;
  const outOfBounds = playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS;

  return (
    <div className="lobby">
      <InvitePanel code={room.code} />

      <ul className="lobby__players" data-testid="lobby-player-list">
        {room.players.map((player) => (
          <li key={player.id} className="lobby__player" data-testid="lobby-player">
            <span>{player.name}</span>
            {player.isHost && <span className="lobby__badge">Hôte</span>}
            <PlayerConnectionBadge player={player} isHost={isHost} onForceDrop={onForceDrop} />
          </li>
        ))}
      </ul>

      <NightSetting seconds={room.nightSeconds} isHost={isHost} onChange={onNightSeconds} />

      {error && (
        <p className="lobby__error" role="alert">
          {error}
        </p>
      )}

      {isHost && (
        <>
          <button
            type="button"
            className="button button--primary"
            disabled={outOfBounds}
            onClick={onStart}
            data-testid="lobby-start-button"
          >
            Démarrer la partie
          </button>
          {outOfBounds && (
            <p className="lobby__notice">
              Il faut entre {MIN_PLAYERS} et {MAX_PLAYERS} joueurs pour démarrer (actuellement{" "}
              {playerCount}).
            </p>
          )}
        </>
      )}

      <ConnectionStatus />
    </div>
  );
}

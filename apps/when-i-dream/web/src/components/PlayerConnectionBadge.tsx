import type { Player } from "@when-i-dream/shared";
import { useGraceCountdown } from "../hooks/useGraceCountdown";

interface PlayerConnectionBadgeProps {
  player: Player;
  isHost: boolean;
  onForceDrop: (playerId: string) => void;
}

/** Renders a player's connection state (reconnecting with a live countdown, or gone for
 *  good) — see docs/steps/08-polish.md #2. Renders nothing for "online" players. Gives the
 *  host a "Continuer sans lui" escape hatch for any non-"online" player. */
export function PlayerConnectionBadge({ player, isHost, onForceDrop }: PlayerConnectionBadgeProps) {
  const remaining = useGraceCountdown(player.graceEndsAt);

  if (player.connection === "online") return null;

  return (
    <span
      className={`player-connection player-connection--${player.connection}`}
      role="status"
      data-testid="player-connection-badge"
      data-connection={player.connection}
      data-player-name={player.name}
    >
      {player.connection === "reconnecting"
        ? `Reconnexion... ${player.name} (${remaining}s)`
        : `${player.name} a quitté la partie`}
      {isHost && (
        <button
          type="button"
          className="button button--ghost button--small"
          onClick={() => onForceDrop(player.id)}
        >
          Continuer sans lui
        </button>
      )}
    </span>
  );
}

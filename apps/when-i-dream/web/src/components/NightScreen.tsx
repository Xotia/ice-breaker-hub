import { useEffect, useRef, useState } from "react";
import type { RoleAssignment, Room } from "@when-i-dream/shared";
import { PlayerConnectionBadge } from "./PlayerConnectionBadge";
import { SideIcon } from "./SideIcon";
import { vibrate } from "../haptics";

interface NightScreenProps {
  room: Room;
  role: RoleAssignment | null;
  /** This client's stable player id (see docs/steps/08-polish.md #2) — no longer read from
   *  the socket, since a reconnect gets a new socket.id but keeps the same player id. */
  myId: string | null;
  isHost: boolean;
  onPass: () => void;
  onMarkFound: () => void;
  onMarkWrong: () => void;
  onForceDrop: (playerId: string) => void;
}

function useCountdown(endsAt: number, ended: boolean): number {
  const [remaining, setRemaining] = useState(() => Math.max(0, endsAt - Date.now()));

  useEffect(() => {
    if (ended) return;
    const interval = setInterval(() => {
      setRemaining(Math.max(0, endsAt - Date.now()));
    }, 250);
    return () => clearInterval(interval);
  }, [endsAt, ended]);

  return remaining;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function NightScreen({
  room,
  role,
  myId,
  isHost,
  onPass,
  onMarkFound,
  onMarkWrong,
  onForceDrop,
}: NightScreenProps) {
  const night = room.night;

  const remaining = useCountdown(night?.endsAt ?? Date.now(), night?.ended ?? true);

  // Haptic feedback when the hourglass runs out — fires once on the false -> true transition
  // so reconnecting into an already-ended round doesn't buzz the phone.
  const wasEnded = useRef(night?.ended ?? false);
  useEffect(() => {
    if (night?.ended && !wasEnded.current) {
      vibrate(200);
    }
    wasEnded.current = night?.ended ?? false;
  }, [night?.ended]);

  if (!night || !role) {
    return <p className="night__loading">Chargement de la phase de Nuit...</p>;
  }

  const isDreamer = role.role === "dreamer";
  const activePlayer = room.players.find((p) => p.id === night.activeSpiritId);
  const fairyCount = night.resolvedCards.filter((card) => card.side === "fairy").length;
  const boogeymanCount = night.resolvedCards.filter((card) => card.side === "boogeyman").length;
  const disconnectedPlayers = room.players.filter((p) => p.connection !== "online");

  return (
    <div className="night" data-testid="night-screen">
      <p className="night__timer" data-testid="night-timer">
        {formatRemaining(remaining)}
      </p>

      <p className="night__count">
        <span>
          <SideIcon side="fairy" /> Côté Fée : {fairyCount}
        </span>
        <span>
          <SideIcon side="boogeyman" /> Côté Croquemitaine : {boogeymanCount}
        </span>
      </p>

      {disconnectedPlayers.length > 0 && (
        <ul className="night__connection-list">
          {disconnectedPlayers.map((player) => (
            <li key={player.id}>
              <PlayerConnectionBadge player={player} isHost={isHost} onForceDrop={onForceDrop} />
            </li>
          ))}
        </ul>
      )}

      {!isDreamer && "dreamWord" in role && (
        <p className="night__word" data-testid="night-word">
          {role.dreamWord}
        </p>
      )}

      {!isDreamer && !night.ended && (
        <>
          <p className="night__turn">
            {night.activeSpiritId === myId
              ? "C'est ton tour de donner un indice à voix haute."
              : `Tour de ${activePlayer?.name ?? "..."}`}
          </p>
          <button
            type="button"
            className="button button--primary button--large"
            disabled={night.activeSpiritId !== myId}
            onClick={onPass}
            data-testid="night-pass-button"
          >
            Passer le mot
          </button>
          <button
            type="button"
            className="button button--primary button--large"
            onClick={onMarkFound}
            data-testid="night-mark-found-button"
          >
            Le Rêveur a trouvé !
          </button>
          <button
            type="button"
            className="button button--large"
            onClick={onMarkWrong}
            data-testid="night-mark-wrong-button"
          >
            Mauvaise réponse
          </button>
        </>
      )}

      {isDreamer && !night.ended && (
        <p className="night__turn">Écoute les indices et propose une réponse quand tu es prêt.</p>
      )}

      {night.ended && (
        <p className="night__turn">
          Le sablier est terminé — révélation des rôles et du récit du Rêveur.
        </p>
      )}
    </div>
  );
}

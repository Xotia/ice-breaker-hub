import { useEffect, useRef, useState } from "react";
import type { RoleAssignment, Room } from "@when-i-dream/shared";
import { JudgedHistory } from "./JudgedHistory";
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
  onPass: (wordNumber: number) => void;
  onMarkFound: (wordNumber: number) => void;
  onMarkWrong: (wordNumber: number) => void;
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

/** Buttons stay inactive this long after a new word, so that a second tap meant for the
 *  previous word does not judge the new one (the same arbiter keeps the buttons). */
const NEW_WORD_LOCK_MS = 800;

function useWordLock(wordNumber: number): boolean {
  const [unlocked, setUnlocked] = useState<number | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => setUnlocked(wordNumber), NEW_WORD_LOCK_MS);
    return () => clearTimeout(timeout);
  }, [wordNumber]);

  return unlocked !== wordNumber;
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

  const locked = useWordLock(night?.wordNumber ?? 0);

  // Haptic feedback when the hourglass runs out — fires once on the false -> true transition
  // so reconnecting into an already-ended round doesn't buzz the phone.
  const wasEnded = useRef(night?.ended ?? false);
  useEffect(() => {
    if (night?.ended && !wasEnded.current) {
      vibrate(200);
    }
    wasEnded.current = night?.ended ?? false;
  }, [night?.ended]);

  if (!night) {
    return <p className="night__loading">Chargement de la phase de Nuit...</p>;
  }
  if (!role) {
    return (
      <p className="night__loading">En attente de ton rôle. Revenu en cours de manche, tu reprends à la suivante.</p>
    );
  }

  const isDreamer = role.role === "dreamer";
  const isArbiter = !isDreamer && room.arbiterId === myId;
  const arbiter = room.players.find((p) => p.id === room.arbiterId);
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

      {!night.ended && (
        <p className="night__turn" data-testid="night-arbiter">
          {isArbiter
            ? "Tu es l'arbitre pour toute la nuit : tu gardes les boutons."
            : `Arbitre de la nuit : ${arbiter?.name ?? "..."}.`}
        </p>
      )}

      {!isDreamer && !night.ended && (
        <p className="night__turn">Les indices tournent à l'oral autour de la table.</p>
      )}

      {isArbiter && !night.ended && (
        <div className="night__actions">
          <ArbiterButton
            variant="found"
            label="Le Rêveur a trouvé !"
            help="Carte côté Fée, mot suivant."
            disabled={locked}
            onClick={() => onMarkFound(night.wordNumber)}
          />
          <ArbiterButton
            variant="wrong"
            label="Mauvaise réponse"
            help="Carte côté Croquemitaine, mot suivant."
            disabled={locked}
            onClick={() => onMarkWrong(night.wordNumber)}
          />
          <ArbiterButton
            variant="pass"
            label="Passer le mot"
            help="Sans réponse : côté Croquemitaine, autre mot."
            disabled={locked}
            onClick={() => onPass(night.wordNumber)}
          />
        </div>
      )}

      {isDreamer && !night.ended && (
        <p className="night__turn">Écoute les indices et propose une réponse quand tu es prêt.</p>
      )}

      {night.ended && (
        <p className="night__turn">
          Le sablier est terminé — révélation des rôles et du récit du Rêveur.
        </p>
      )}

      {/* Under the buttons, so that it never moves them. */}
      {room.history && <JudgedHistory history={room.history} />}
    </div>
  );
}

const TEST_IDS = { found: "night-mark-found", wrong: "night-mark-wrong", pass: "night-pass" };

function ArbiterButton({
  variant,
  label,
  help,
  disabled,
  onClick,
}: {
  variant: keyof typeof TEST_IDS;
  label: string;
  help: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div className="night__action">
      <button
        type="button"
        className={`button button--large night__button--${variant}`}
        disabled={disabled}
        onClick={onClick}
        aria-describedby={`help-${variant}`}
        data-testid={`${TEST_IDS[variant]}-button`}
      >
        {label}
      </button>
      <p className="night__help" id={`help-${variant}`}>
        {help}
      </p>
    </div>
  );
}

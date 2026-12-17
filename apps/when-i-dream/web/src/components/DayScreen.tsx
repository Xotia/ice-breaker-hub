import { useEffect, useRef, useState } from "react";
import type { RoleAssignment, Room, RoundScoreBreakdown } from "@when-i-dream/shared";
import { PlayerConnectionBadge } from "./PlayerConnectionBadge";
import { ROLE_LABELS } from "../roleInfo";
import { SideIcon } from "./SideIcon";
import { vibrate } from "../haptics";

interface DayScreenProps {
  room: Room;
  role: RoleAssignment | null;
  isHost: boolean;
  onSubmitRecount: (citedCount: number) => void;
  onNextRound: () => void;
  onForceDrop: (playerId: string) => void;
}

/** Composes the "why" text for a single player's round score breakdown, entirely from server
 *  data — no point values hardcoded here (see apps/server/src/scoring.ts). */
function describeScore(roleLabel: string, breakdown: RoundScoreBreakdown): string {
  const parts: string[] = [];
  if (breakdown.role === "boogeyman") {
    parts.push(
      `${breakdown.basePoints} pour ${breakdown.boogeymanCount} carte(s) côté Croquemitaine`,
    );
  } else {
    parts.push(`${breakdown.basePoints} pour ${breakdown.fairyCount} carte(s) côté Fée`);
  }
  if (breakdown.bonusApplied) {
    const bonusText =
      breakdown.role === "dreamer" ? "bonus tous les Éléments cités" : "bonus Fée == Croquemitaine";
    parts.push(`${breakdown.bonusPoints} ${bonusText}`);
  }
  const sign = breakdown.total >= 0 ? "+" : "";
  return `${roleLabel} : ${sign}${breakdown.total} (${parts.join(" + ")})`;
}

export function DayScreen({
  room,
  role,
  isHost,
  onSubmitRecount,
  onNextRound,
  onForceDrop,
}: DayScreenProps) {
  const [citedCount, setCitedCount] = useState<number>(0);
  const day = room.day;

  // Haptic feedback when round scores are revealed — fires once on the false -> true
  // transition so reconnecting into an already-scored round doesn't buzz the phone.
  const wasScored = useRef(day?.scored ?? false);
  useEffect(() => {
    if (day?.scored && !wasScored.current) {
      vibrate([80, 40, 80]);
    }
    wasScored.current = day?.scored ?? false;
  }, [day?.scored]);

  if (!day) {
    return <p className="day__loading">Chargement de la phase de Jour...</p>;
  }

  const isDreamer = role?.role === "dreamer";

  return (
    <div className="day" data-testid="day-screen">
      <section className="day__reveal">
        <h2 className="day__heading">Rôles de la manche</h2>
        <ul className="day__players">
          {room.players.map((player) => {
            const revealedRole = day.revealedRoles[player.id]?.role ?? "dreamer";
            return (
              <li key={player.id} className="day__player">
                <span>{player.name}</span>
                <span className="day__player-role">
                  {(revealedRole === "fairy" || revealedRole === "boogeyman") && (
                    <SideIcon side={revealedRole} />
                  )}
                  {ROLE_LABELS[revealedRole]}
                </span>
                <PlayerConnectionBadge player={player} isHost={isHost} onForceDrop={onForceDrop} />
              </li>
            );
          })}
        </ul>
      </section>

      {!day.scored && (
        <section className="day__recount">
          <h2 className="day__heading">Raconte ton rêve</h2>
          {day.fairyWords.length === 0 && (
            <p className="day__notice">
              Aucune carte côté Fée cette manche — pas de récit à valider.
            </p>
          )}
          {day.fairyWords.length > 0 && (
            <ul className="day__word-list">
              {day.fairyWords.map((word) => (
                <li key={word} className="day__word-list-item">
                  {word}
                </li>
              ))}
            </ul>
          )}

          {isDreamer && (
            <>
              {day.fairyWords.length > 0 && (
                <label className="day__recount-count">
                  Combien de mots as-tu cités pendant ton récit ?
                  <input
                    type="number"
                    min={0}
                    max={day.fairyWords.length}
                    value={citedCount}
                    onChange={(e) => setCitedCount(Number(e.target.value))}
                    data-testid="day-recount-count-input"
                  />
                </label>
              )}
              <button
                type="button"
                className="button button--primary"
                onClick={() =>
                  onSubmitRecount(day.fairyWords.length > 0 ? citedCount : 0)
                }
                data-testid="day-submit-recount-button"
              >
                Valider le récit
              </button>
            </>
          )}

          {!isDreamer && <p className="day__notice">En attente du récit du Rêveur...</p>}
        </section>
      )}

      {day.scored && day.roundScores && (
        <section className="day__scores" data-testid="day-scores-section">
          <h2 className="day__heading">Scores de la manche</h2>
          <ul className="day__score-list">
            {room.players.map((player) => {
              const breakdown = day.roundScores?.[player.id];
              if (!breakdown) return null;
              return (
                <li key={player.id} className="day__score-item">
                  {player.name} — {describeScore(ROLE_LABELS[breakdown.role], breakdown)}
                </li>
              );
            })}
          </ul>

          <h2 className="day__heading">Scores cumulés</h2>
          <ul className="day__total-list">
            {room.players.map((player) => (
              <li key={player.id} className="day__total-item">
                <span>{player.name}</span>
                <span>{room.scores[player.id] ?? 0}</span>
              </li>
            ))}
          </ul>

          {isHost && (
            <button
              type="button"
              className="button button--primary"
              onClick={onNextRound}
              data-testid="day-next-round-button"
            >
              Manche suivante
            </button>
          )}
        </section>
      )}
    </div>
  );
}

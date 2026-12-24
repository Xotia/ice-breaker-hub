import { useEffect, useRef } from "react";
import type { Room, RoundScoreBreakdown } from "@when-i-dream/shared";
import { BarButton } from "./BarButton";
import { JudgedHistory } from "./JudgedHistory";
import { PlayerConnectionBadge } from "./PlayerConnectionBadge";
import { ROLE_LABELS } from "../roleInfo";
import { SideIcon } from "./SideIcon";
import { vibrate } from "../haptics";

interface DayScreenProps {
  room: Room;
  myId: string | null;
  isHost: boolean;
  onCheckWord: (index: number, checked: boolean) => void;
  onSubmitRecount: () => void;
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
  myId,
  isHost,
  onCheckWord,
  onSubmitRecount,
  onNextRound,
  onForceDrop,
}: DayScreenProps) {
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

  const isDreamer = myId === room.dreamerId;
  const isArbiter = myId === room.arbiterId;
  const arbiterName = room.players.find((p) => p.id === room.arbiterId)?.name ?? "...";
  const foundCount = room.night?.resolvedCards.filter((card) => card.side === "fairy").length ?? 0;
  const hostName = room.players.find((p) => p.isHost)?.name ?? "...";
  const showScores = day.scored && Boolean(day.roundScores);
  const showRecountButton = !day.scored && isArbiter;

  return (
    <div className="day" data-testid="day-screen">
      <section className="day__reveal">
        <h2 className="day__heading">Rôles de la manche</h2>
        <ul className="day__players">
          {room.players.map((player) => {
            const revealedRole = day.revealedRoles[player.id];
            return (
              <li key={player.id} className="day__player">
                <span>{player.name}</span>
                <span className="day__player-role">
                  {(revealedRole === "fairy" || revealedRole === "boogeyman") && (
                    <SideIcon side={revealedRole} />
                  )}
                  {revealedRole ? ROLE_LABELS[revealedRole] : "Sans rôle"}
                </span>
                <PlayerConnectionBadge player={player} isHost={isHost} onForceDrop={onForceDrop} />
              </li>
            );
          })}
        </ul>
      </section>

      {!day.scored && (
        <section className="day__recount">
          <h2 className="day__heading">{isDreamer ? "Raconte ton rêve" : "Le récit du Rêveur"}</h2>
          {isDreamer && foundCount > 0 && (
            <p className="day__story">
              Raconte ton rêve à voix haute en citant les mots que tu as trouvés (il y en a{" "}
              {foundCount}).
            </p>
          )}
          {foundCount === 0 && (
            <p className="day__notice">
              Aucune carte côté Fée cette manche — pas de récit à valider.
            </p>
          )}
          {!isDreamer && foundCount > 0 && (
            <>
              <p className="day__notice">
                {isArbiter
                  ? "Tu es l'arbitre : coche les mots que le Rêveur cite, puis valide."
                  : `${arbiterName}, l'arbitre, coche les mots cités.`}
              </p>
              <ul className="day__word-list">
                {day.fairyWords.map((word, index) => (
                  <li key={index} className="day__word-list-item">
                    <label className="day__check">
                      <input
                        type="checkbox"
                        checked={day.checkedIndexes.includes(index)}
                        disabled={!isArbiter}
                        onChange={(event) => onCheckWord(index, event.target.checked)}
                      />
                      {word}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}

          {!isArbiter && (
            <p className="day__notice">En attente de la validation de {arbiterName}.</p>
          )}
        </section>
      )}

      {day.cancelled && (
        <p className="day__story">Le Rêveur a quitté : manche annulée, aucun point.</p>
      )}

      {day.scored && !day.cancelled && day.fairyWords.length > 0 && (
        <section className="day__recount">
          <h2 className="day__heading">Mots trouvés cette nuit</h2>
          <ul className="day__word-list">
            {day.fairyWords.map((word, index) => (
              <li key={index} className="day__word-list-item">
                {word} — {day.checkedIndexes.includes(index) ? "cité" : "oublié"}
              </li>
            ))}
          </ul>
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
        </section>
      )}

      {/* Absent from the Dreamer's state until the round is scored. */}
      {room.history && <JudgedHistory history={room.history} />}

      {/* Always rendered, so that screen readers announce the text when it arrives. */}
      <div
        className={showScores || showRecountButton ? "day-bar" : undefined}
        data-testid="day-next-bar"
      >
        <p className="day-bar__text" role="status">
          {showScores &&
            (isHost
              ? "À toi de lancer la suite"
              : `En attente de ${hostName} pour la manche suivante.`)}
        </p>
        {showRecountButton && (
          <BarButton
            key="recount"
            label={foundCount > 0 ? "Valider le récit" : "Continuer"}
            onClick={onSubmitRecount}
            testId="day-submit-recount-button"
          />
        )}
        {showScores && isHost && (
          <BarButton
            key="next"
            label="Manche suivante"
            onClick={onNextRound}
            testId="day-next-round-button"
          />
        )}
      </div>
    </div>
  );
}

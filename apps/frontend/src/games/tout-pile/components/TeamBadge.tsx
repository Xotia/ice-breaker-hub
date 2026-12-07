import PlayerAvatar from "../../../components/shared/PlayerAvatar";
import type { Team } from "../store/gameStore";

interface TeamBadgeProps {
  team: Team;
  /** Libellé au-dessus du nom (ex: "Équipe qui répond"). */
  label?: string;
  fallbackName?: string;
  showScore?: boolean;
}

/** Rond de couleur + nom (+ score) d'une équipe, réutilisé sur GamePage et ResultsPage. */
export default function TeamBadge({
  team,
  label,
  fallbackName = "Équipe",
  showScore = true,
}: TeamBadgeProps) {
  return (
    <div className="tp-team-header">
      <PlayerAvatar avatar={team.color} size={32} />
      <div>
        {label && <div className="tp-team-label">{label}</div>}
        <div className="tp-team-name">{team.name || fallbackName}</div>
      </div>
      {showScore && <strong className="tp-team-score">{team.score} pts</strong>}
    </div>
  );
}

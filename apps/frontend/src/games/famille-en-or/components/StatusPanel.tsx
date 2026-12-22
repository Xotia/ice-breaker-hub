// Scores, cagnotte et fautes : communs à la vue animateur et au tableau.

import { MAX_FAULTS, otherTeam, type GameState, type TeamIndex } from "../lib/logic";

const TEAMS: TeamIndex[] = [0, 1];

/** Équipe mise en avant, et pourquoi (écrit, pas seulement encadré). */
function highlight({ phase, control, winner }: GameState): [TeamIndex | null, string] {
  if (phase === "play") return [control, "a la main"];
  if (phase === "steal" && control !== null) return [otherTeam(control), "tente le vol"];
  return [winner, "remporte la manche"];
}

export default function StatusPanel({ game }: { game: GameState }) {
  const [active, label] = highlight(game);
  return (
    <div className="feo-status">
      {TEAMS.map((team) => (
        <div
          key={team}
          className={`feo-team ${active === team ? "feo-team-active" : ""}`}
          data-testid={`equipe-${team}`}
        >
          <span className="feo-team-name">{game.teams[team]}</span>
          <strong>{game.scores[team]}</strong>
          {active === team && <span className="feo-hand">{label}</span>}
        </div>
      ))}
      <div className="feo-pot" data-testid="cagnotte">
        <span>Cagnotte</span>
        <strong>{game.pot}</strong>
      </div>
      <div className="feo-faults" data-testid="fautes">
        <span aria-hidden="true" className="feo-crosses">
          {Array.from({ length: MAX_FAULTS }, (_, i) => (
            <span key={i} className={i < game.faults ? "feo-cross-on" : "feo-cross-off"}>
              {i < game.faults ? "X" : "–"}
            </span>
          ))}
        </span>
        <span>
          Fautes : {game.faults} sur {MAX_FAULTS}
        </span>
      </div>
    </div>
  );
}

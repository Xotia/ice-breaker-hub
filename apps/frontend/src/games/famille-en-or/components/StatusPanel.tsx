// Scores, cagnotte et fautes : communs à la vue animateur et au tableau. En
// « Chacun son tour », pas de cagnotte : points de la manche et fautes sont dans
// la case de chaque équipe.

import { MAX_FAULTS, isOut, otherTeam, type GameState, type TeamIndex } from "../lib/logic";

const TEAMS: TeamIndex[] = [0, 1];

/** Équipe mise en avant, et pourquoi (écrit, pas seulement encadré). */
function highlight({ phase, control, winner }: GameState): [TeamIndex | null, string] {
  if (phase === "play") return [control, "a la main"];
  if (phase === "steal" && control !== null) return [otherTeam(control), "tente le vol"];
  return [winner, "remporte la manche"];
}

function Crosses({ faults }: { faults: number }) {
  return (
    <span aria-hidden="true" className="feo-crosses">
      {Array.from({ length: MAX_FAULTS }, (_, i) => (
        <span key={i} className={i < faults ? "feo-cross-on" : "feo-cross-off"}>
          {i < faults ? "X" : "–"}
        </span>
      ))}
    </span>
  );
}

export default function StatusPanel({ game }: { game: GameState }) {
  const [active, label] = highlight(game);
  const alternance = game.rule === "alternance";
  return (
    <div className={`feo-status ${alternance ? "feo-status-alt" : ""}`}>
      {TEAMS.map((team) => (
        <div
          key={team}
          className={`feo-team ${active === team ? "feo-team-active" : ""}`}
          data-testid={`equipe-${team}`}
        >
          <span className="feo-team-name">{game.teams[team]}</span>
          <strong>{game.scores[team]}</strong>
          {alternance && (
            <>
              <span className="feo-round-points">Cette manche : {game.roundPoints[team]}</span>
              <span className="feo-team-faults">
                <Crosses faults={game.teamFaults[team]} />
                <span>
                  Fautes : {game.teamFaults[team]} sur {MAX_FAULTS}
                </span>
              </span>
            </>
          )}
          {alternance && isOut(game, team) && <span className="feo-out">ne joue plus</span>}
          {active === team && !isOut(game, team) && <span className="feo-hand">{label}</span>}
        </div>
      ))}
      {!alternance && (
        <>
          <div className="feo-pot" data-testid="cagnotte">
            <span>Cagnotte</span>
            <strong>{game.pot}</strong>
          </div>
          <div className="feo-faults" data-testid="fautes">
            <Crosses faults={game.faults} />
            <span>
              Fautes : {game.faults} sur {MAX_FAULTS}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

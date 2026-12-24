import PlayerAvatar from "../../../components/shared/PlayerAvatar";
import type { View } from "../store/gameStore";
import Scores from "./Scores";

export default function Recap({ view }: { view: View }) {
  return (
    <>
      <section className="card">
        <h2>Manche {view.round}</h2>
        <ol className="scoreboard-list" data-testid="classement-manche">
          {view.ranking.map((row) => (
            <li key={row.playerId} className="scoreboard-row">
              <span className="scoreboard-rank">{row.rank ?? "–"}</span>
              <PlayerAvatar avatar={row.avatar} size={28} />
              <span className="scoreboard-pseudo">
                {row.pseudo}
                <small className="dt-was">{row.name}</small>
              </span>
              <span className="scoreboard-points">+{row.points}</span>
            </li>
          ))}
        </ol>
      </section>
      <Scores view={view} title="Total" />
    </>
  );
}

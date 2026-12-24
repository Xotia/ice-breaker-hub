import PlayerAvatar from "../../../components/shared/PlayerAvatar";
import { rang } from "../../../components/shared/rang";
import type { View } from "../store/gameStore";

export default function Scores({ view, title }: { view: View; title: string }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <ol className="scoreboard-list">
        {view.scores.map((row) => (
          <li
            key={row.playerId}
            className={`scoreboard-row${row.playerId === view.you ? " scoreboard-me" : ""}`}
          >
            <span className="scoreboard-rank">{rang(view.scores, row.points)}</span>
            <PlayerAvatar avatar={row.avatar} size={28} />
            <span className="scoreboard-pseudo">
              {row.pseudo}
              {row.left && " (parti)"}
            </span>
            <span className="scoreboard-points">
              {row.points} pt{row.points > 1 ? "s" : ""}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

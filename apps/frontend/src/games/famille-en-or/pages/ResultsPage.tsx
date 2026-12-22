// Résultats "Une famille en or" : scores des deux équipes, égalité signalée.

import { Navigate, useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { winners } from "../lib/logic";
import { useGameStore } from "../store/gameStore";

export default function ResultsPage() {
  const navigate = useNavigate();
  const game = useGameStore((s) => s.game);
  const reset = useGameStore((s) => s.reset);

  if (!game || game.phase !== "results") return <Navigate to="/famille-en-or" replace />;

  const top = winners(game);
  const ranking = game.teams
    .map((name, i) => ({ name, i, score: game.scores[i] }))
    .sort((a, b) => b.score - a.score);

  function handleReplay() {
    reset();
    navigate("/famille-en-or");
  }

  return (
    <main className="page feo">
      <BackToHubButton />

      <h1>Résultats</h1>

      {top.length === 1 ? (
        <div className="winner-banner">{game.teams[top[0]]} remporte la partie !</div>
      ) : (
        <div className="exaequo-banner">
          Égalité entre {game.teams[0]} et {game.teams[1]} !
        </div>
      )}

      <section className="card">
        <ul className="tu-scores">
          {ranking.map((team) => (
            <li key={team.i}>
              <strong>{team.name}</strong> : {team.score} point{team.score > 1 ? "s" : ""}
            </li>
          ))}
        </ul>
      </section>

      <button type="button" className="btn btn-primary btn-large" onClick={handleReplay}>
        Rejouer
      </button>
    </main>
  );
}

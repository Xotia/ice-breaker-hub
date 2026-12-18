// Résultats "Time's Up" : score par équipe cumulé sur les 3 manches, rejouer, retour au hub.

import { Navigate, useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { ROUND_COUNT, teamLabel, winners } from "../lib/logic";
import { useGameStore } from "../store/gameStore";

export default function ResultsPage() {
  const navigate = useNavigate();
  const game = useGameStore((s) => s.game);
  const reset = useGameStore((s) => s.reset);

  if (!game || game.phase !== "results") return <Navigate to="/times-up" replace />;

  const top = winners(game);

  function handleReplay() {
    reset();
    navigate("/times-up");
  }

  return (
    <main className="page">
      <BackToHubButton />

      <h1>Résultats</h1>

      {top.length === 1 ? (
        <div className="winner-banner">
          🏆 {teamLabel(game.teams[top[0]], top[0])} remporte la partie !
        </div>
      ) : (
        <div className="exaequo-banner">
          Égalité entre {top.map((i) => teamLabel(game.teams[i], i)).join(" et ")} !
        </div>
      )}

      <section className="card">
        <ul className="tu-scores">
          {game.teams.map((t, i) => (
            <li key={i}>
              <strong>{teamLabel(t, i)}</strong> : {t.score} pts (
              {Array.from({ length: ROUND_COUNT }, (_, r) => game.roundScores[r][i]).join(" + ")})
            </li>
          ))}
        </ul>
      </section>

      <button className="btn btn-primary btn-large" onClick={handleReplay}>
        Rejouer
      </button>
    </main>
  );
}

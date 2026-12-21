// Résultats "Qui suis-je ?" : classement, égalité signalée, rejouer.

import { Navigate, useNavigate } from "react-router-dom";
import BackToHubButton from "../../../hub/BackToHubButton";
import { scores, totalTurns, winners } from "../lib/logic";
import { useGameStore } from "../store/gameStore";

export default function ResultsPage() {
  const navigate = useNavigate();
  const game = useGameStore((s) => s.game);
  const reset = useGameStore((s) => s.reset);

  if (!game || game.phase !== "results") return <Navigate to="/qui-suis-je" replace />;

  const all = scores(game);
  const top = winners(game);
  const ranking = game.players
    .map((name, i) => ({ name, i, score: all[i] }))
    .sort((a, b) => b.score - a.score);

  function handleReplay() {
    reset();
    navigate("/qui-suis-je");
  }

  return (
    <main className="page qsj">
      <BackToHubButton />

      <h1>Résultats</h1>

      {top.length === 1 ? (
        <div className="winner-banner">{game.players[top[0]]} remporte la partie !</div>
      ) : (
        <div className="exaequo-banner">
          Égalité entre {top.map((i) => game.players[i]).join(" et ")} !
        </div>
      )}

      {game.turns.length < totalTurns(game) && (
        <p>
          Paquet épuisé : {game.turns.length} tour{game.turns.length > 1 ? "s joués" : " joué"} sur{" "}
          {totalTurns(game)}.
        </p>
      )}

      <section className="card">
        <ul className="tu-scores">
          {ranking.map((p) => (
            <li key={p.i}>
              <strong>{p.name}</strong> : {p.score} pt{p.score > 1 ? "s" : ""}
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

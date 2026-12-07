// Scores finaux "Tout Pile" : gagnant, "Rejouer" (reset + retour setup), "Hub".

import { useNavigate } from "react-router-dom";
import TeamBadge from "../components/TeamBadge";
import { useGameStore, type TeamId } from "../store/gameStore";

export default function ResultsPage() {
  const navigate = useNavigate();
  const teams = useGameStore((s) => s.teams);
  const reset = useGameStore((s) => s.reset);

  const winner: TeamId | null =
    teams.a.score === teams.b.score ? null : teams.a.score > teams.b.score ? "a" : "b";

  function handleReplay() {
    reset();
    navigate("/tout-pile");
  }

  function handleHub() {
    reset();
    navigate("/");
  }

  return (
    <main className="page">
      <h1>Résultats</h1>

      {winner ? (
        <div className="winner-banner">
          🏆 {teams[winner].name || (winner === "a" ? "Équipe A" : "Équipe B")} remporte la
          partie !
        </div>
      ) : (
        <div className="exaequo-banner">Égalité parfaite !</div>
      )}

      <section className="card">
        <TeamBadge team={teams.a} label="Équipe A" fallbackName="Équipe A" />
        <TeamBadge team={teams.b} label="Équipe B" fallbackName="Équipe B" />
      </section>

      <div className="btn-group">
        <button className="btn btn-primary btn-large" onClick={handleReplay}>
          Rejouer
        </button>
        <button className="btn btn-ghost" onClick={handleHub}>
          Hub
        </button>
      </div>
    </main>
  );
}

// Page de jeu "Une famille en or" : vue animateur et vue tableau du même état.
// La partie est en mémoire : elle survit à un téléphone verrouillé.

import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import AnimatorView from "../components/AnimatorView";
import Board from "../components/Board";
import { useGameStore } from "../store/gameStore";

export default function GamePage() {
  const navigate = useNavigate();
  const game = useGameStore((s) => s.game);
  const [board, setBoard] = useState(false);

  const phase = game?.phase;
  useEffect(() => {
    if (phase === "results") navigate("/famille-en-or/results", { replace: true });
  }, [phase, navigate]);

  if (!game) return <Navigate to="/famille-en-or" replace />;
  // Rien à afficher le temps de passer aux résultats.
  if (game.phase === "results") return null;

  return (
    <main className={`page feo ${board ? "feo-board" : ""}`}>
      <div className="feo-topbar">
        <h1>Une famille en or</h1>
        {/* Même élément dans les deux vues : le focus clavier y reste. */}
        <button type="button" className="btn btn-secondary" onClick={() => setBoard(!board)}>
          {board ? "Vue animateur" : "Montrer le tableau"}
        </button>
      </div>
      {board ? <Board game={game} /> : <AnimatorView />}
    </main>
  );
}

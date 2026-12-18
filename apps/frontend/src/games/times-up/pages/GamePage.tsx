// Page de jeu "Time's Up" : règle de la manche, passage du téléphone (cartes
// masquées), tour chronométré, récapitulatif de manche. Les règles sont dans
// lib/logic.ts ; ici, uniquement l'affichage et le minuteur.

import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ROUND_COUNT, ROUND_RULES, currentCard, teamLabel, type GameState } from "../lib/logic";
import { signalTimeUp } from "../lib/signal";
import { useGameStore } from "../store/gameStore";

function Scoreboard({ game }: { game: GameState }) {
  return (
    <div className="scoreboard-mini">
      {game.teams.map((t, i) => (
        <span key={i} className="score-chip">
          {teamLabel(t, i)} : {t.score}
        </span>
      ))}
    </div>
  );
}

/** Tour en cours : minuteur calé sur l'heure d'échéance, donc exact même si l'onglet ralentit. */
function TurnView({ game }: { game: GameState }) {
  const turnSeconds = useGameStore((s) => s.turnSeconds);
  const found = useGameStore((s) => s.found);
  const pass = useGameStore((s) => s.pass);
  const timeUp = useGameStore((s) => s.timeUp);
  const [deadline] = useState(() => Date.now() + turnSeconds * 1000);
  const [remaining, setRemaining] = useState(turnSeconds);
  const over = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      setRemaining(Math.max(0, left));
      if (left <= 0 && !over.current) {
        over.current = true;
        clearInterval(id);
        signalTimeUp();
        timeUp();
      }
    }, 250);
    return () => clearInterval(id);
  }, [deadline, timeUp]);

  return (
    <section className="card tu-turn">
      <div className="tu-timer" data-testid="timer" aria-live="off">
        {remaining} s
      </div>
      <p className="tu-card" data-testid="carte">
        {currentCard(game)}
      </p>
      <p className="hint">
        {game.pile.length} carte{game.pile.length > 1 ? "s" : ""} à faire deviner
      </p>
      <div className="btn-group">
        <button className="btn btn-primary btn-large" onClick={found}>
          Trouvé
        </button>
        <button className="btn btn-secondary btn-large" onClick={pass}>
          Passer
        </button>
      </div>
    </section>
  );
}

export default function GamePage() {
  const navigate = useNavigate();
  const game = useGameStore((s) => s.game);
  const turnSeconds = useGameStore((s) => s.turnSeconds);
  const beginRound = useGameStore((s) => s.beginRound);
  const beginTurn = useGameStore((s) => s.beginTurn);
  const continueAfterRound = useGameStore((s) => s.continueAfterRound);

  const phase = game?.phase;
  useEffect(() => {
    if (phase === "results") navigate("/times-up/results", { replace: true });
  }, [phase, navigate]);

  if (!game) return <Navigate to="/times-up" replace />;

  const rule = ROUND_RULES[game.round];
  const team = teamLabel(game.teams[game.teamIndex], game.teamIndex);

  return (
    <main className="page">
      <div className="game-header">
        <h1>⏱️ Time's Up</h1>
        <Scoreboard game={game} />
      </div>

      {game.phase === "rules" && (
        <section className="card">
          <p className="tp-team-label">
            Manche {game.round + 1} sur {ROUND_COUNT}
          </p>
          <h2>{rule.title}</h2>
          <p>{rule.rule}</p>
          <p className="hint">{game.pile.length} cartes, remélangées.</p>
          <button className="btn btn-primary btn-large" onClick={beginRound}>
            C'est parti
          </button>
        </section>
      )}

      {game.phase === "handover" && (
        <section className="card">
          <p className="tp-team-label">
            Manche {game.round + 1} : {rule.title}
          </p>
          <h2>Passe le téléphone à l'équipe {team}</h2>
          <p className="hint">
            Les cartes sont masquées. Un tour dure {turnSeconds} s ; celui qui fait deviner garde
            le téléphone.
          </p>
          <button className="btn btn-primary btn-large" onClick={beginTurn}>
            Prêt, lancer le tour
          </button>
        </section>
      )}

      {game.phase === "turn" && <TurnView game={game} />}

      {game.phase === "roundEnd" && (
        <section className="card">
          <h2>Manche {game.round + 1} terminée</h2>
          <p className="hint">Toutes les cartes ont été trouvées.</p>
          <ul className="tu-scores">
            {game.teams.map((t, i) => (
              <li key={i}>
                {teamLabel(t, i)} : +{game.roundScores[game.round][i]} (total {t.score})
              </li>
            ))}
          </ul>
          <button className="btn btn-primary btn-large" onClick={continueAfterRound}>
            {game.round >= ROUND_COUNT - 1 ? "Voir les résultats" : "Manche suivante"}
          </button>
        </section>
      )}
    </main>
  );
}

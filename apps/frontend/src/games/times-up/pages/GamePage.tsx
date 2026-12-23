// Page de jeu "Time's Up" : règle de la manche, passage du téléphone (cartes
// masquées), tour chronométré, choix de fin de manche 1, récapitulatif de manche. Les règles sont dans
// lib/logic.ts ; ici, uniquement l'affichage et le minuteur.

import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import ExitDoor, { LOST_GAME_MESSAGE } from "../../../hub/ExitDoor";
import { playDing, playTick, unlockAudio } from "../../../lib/chrono";
import { ROUND_COUNT, ROUND_RULES, currentCard, teamLabel, type GameState } from "../lib/logic";
import { useSecondsLeft } from "../lib/useSecondsLeft";
import { useGameStore } from "../store/gameStore";

const cards = (n: number) => `${n} carte${n > 1 ? "s" : ""}`;
const foundCards = (n: number) => `${cards(n)} trouvée${n > 1 ? "s" : ""}`;

/** Manche 1 : les cartes trouvées ; ensuite : ce qu'il reste à faire deviner. */
function counter(game: GameState): string {
  if (game.round === 0) return foundCards(game.cards.length);
  return `${cards(game.pile.length)} restante${game.pile.length > 1 ? "s" : ""}`;
}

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
  const remaining = useSecondsLeft(deadline);
  const over = useRef(false);

  // Un tic par changement de seconde. Le ding ne sonne que si le temps est
  // écoulé : une pile vidée démonte le tour avant l'échéance.
  useEffect(() => {
    if (remaining > 0) {
      playTick(remaining <= 10);
      return;
    }
    if (over.current) return;
    over.current = true;
    playDing();
    timeUp();
  }, [remaining, timeUp]);

  return (
    <section className="card tu-turn">
      <div className="tu-timer" data-testid="timer" aria-live="off">
        {remaining} s
      </div>
      <p className="tu-card" data-testid="carte">
        {currentCard(game)}
      </p>
      <p className="hint">{counter(game)}</p>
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
  const anotherTurn = useGameStore((s) => s.anotherTurn);
  const reset = useGameStore((s) => s.reset);

  const phase = game?.phase;
  useEffect(() => {
    if (phase === "results") navigate("/times-up/results", { replace: true });
  }, [phase, navigate]);

  if (!game) return <Navigate to="/times-up" replace />;

  const rule = ROUND_RULES[game.round];
  const team = teamLabel(game.teams[game.teamIndex], game.teamIndex);

  function quit() {
    navigate("/times-up", { replace: true });
    reset();
  }

  return (
    <main className="page">
      <ExitDoor message={LOST_GAME_MESSAGE} onQuit={quit} />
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
          <p className="hint">
            {game.round === 0
              ? "Tout le paquet, mélangé. Les cartes trouvées serviront aux manches suivantes."
              : `Les ${foundCards(game.pile.length)}, remélangées.`}
          </p>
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
          {game.round > 0 && <p className="hint">{counter(game)}</p>}
          <p className="hint">
            Les cartes sont masquées. Un tour dure {turnSeconds} s ; celui qui fait deviner garde
            le téléphone.
          </p>
          <button
            className="btn btn-primary btn-large"
            onClick={() => {
              unlockAudio();
              beginTurn();
            }}
          >
            Prêt, lancer le tour
          </button>
        </section>
      )}

      {game.phase === "turn" && <TurnView game={game} />}

      {game.phase === "choice" && (
        <section className="card">
          <h2>Chaque équipe a joué</h2>
          <p role="status">{foundCards(game.cards.length)}.</p>
          <p className="hint">
            {game.cards.length === 0
              ? "Les manches suivantes reprennent les cartes trouvées : il en faut au moins une."
              : "Les manches suivantes reprennent ces cartes. Pour en avoir plus, refaites un tour."}
          </p>
          <button className="btn btn-secondary btn-large" onClick={anotherTurn}>
            Refaire un tour
          </button>
          {game.cards.length > 0 && (
            <button className="btn btn-primary btn-large" onClick={continueAfterRound}>
              Passer à la manche 2
            </button>
          )}
        </section>
      )}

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

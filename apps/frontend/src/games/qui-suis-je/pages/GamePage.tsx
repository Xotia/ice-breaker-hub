// Page de jeu "Qui suis-je ?" : passage au joueur suivant, décompte, tour,
// récapitulatif. Les règles sont dans lib/logic.ts ; les échéances sont dans la
// partie, donc le minuteur survit à un téléphone verrouillé.

import { useEffect } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import ExitDoor, { LOST_GAME_MESSAGE } from "../../../hub/ExitDoor";
import { playDing, playTick, unlockAudio } from "../../../lib/chrono";
import { useSecondsLeft } from "../../times-up/lib/useSecondsLeft";
import FitWord from "../components/FitWord";
import { foundCount, isLastTurn, totalTurns, type GameState, type Outcome } from "../lib/logic";
import { useGameStore } from "../store/gameStore";

const OUTCOME_LABELS: Record<Outcome, string> = {
  found: "Trouvé",
  passed: "Passé",
  timeout: "Pas trouvé à temps",
};

function RotateHint() {
  return <p className="qsj-rotate">Tourne le téléphone en paysage.</p>;
}

/** Secondes avant `deadline` ; fait avancer la partie à l'échéance. */
function useTurnClock(deadline: number): number {
  const tick = useGameStore((s) => s.tick);
  const remaining = useSecondsLeft(deadline);
  useEffect(() => {
    if (remaining <= 0) tick();
  }, [remaining, tick]);
  return remaining;
}

function CountdownView({ game }: { game: GameState }) {
  const remaining = useTurnClock(game.startsAt);
  return (
    <section className="qsj-screen">
      <RotateHint />
      <div className="qsj-countdown">
        <p>Pose le téléphone devant toi, écran vers les autres</p>
        <strong data-testid="decompte">{remaining}</strong>
      </div>
    </section>
  );
}

function TurnView({ game }: { game: GameState }) {
  const remaining = useTurnClock(game.endsAt);
  const answer = useGameStore((s) => s.answer);

  // Un tic par changement de seconde : après un verrouillage, un seul tic et
  // non une rafale de rattrapage.
  useEffect(() => {
    if (remaining > 0) playTick(remaining <= 10);
  }, [remaining]);

  return (
    <section className="qsj-screen">
      <RotateHint />
      <div className="qsj-bar">
        <p>{game.players[game.playerIndex]}</p>
        <div className="qsj-timer" data-testid="timer">
          {remaining} s
        </div>
        <p>Trouvés : {foundCount(game.turns[game.turns.length - 1])}</p>
      </div>
      <FitWord text={game.pile[0]} />
      <div className="qsj-actions">
        <button className="btn qsj-pass" onClick={() => answer("passed")}>
          Passé
        </button>
        <button className="btn qsj-found" onClick={() => answer("found")}>
          Trouvé
        </button>
      </div>
    </section>
  );
}

function RecapView({ game }: { game: GameState }) {
  const next = useGameStore((s) => s.next);
  const entries = game.turns[game.turns.length - 1];
  const timedOut = entries.at(-1)?.outcome === "timeout";
  const found = foundCount(entries);

  // Seul le temps écoulé sonne : un paquet vidé se voit à l'écran.
  useEffect(() => {
    if (timedOut) playDing();
  }, [timedOut]);

  return (
    <section className="card">
      <div role="status">
        <h2>{timedOut ? "Temps écoulé !" : "Paquet épuisé !"}</h2>
      </div>
      <p>
        {game.players[game.playerIndex]} : {found} mot{found > 1 ? "s" : ""} trouvé
        {found > 1 ? "s" : ""}
      </p>
      <ul className="tu-scores">
        {entries.map((e) => (
          <li key={e.card}>
            {e.card} : {OUTCOME_LABELS[e.outcome]}
          </li>
        ))}
      </ul>
      <button className="btn btn-primary btn-large" onClick={next}>
        {isLastTurn(game) ? "Voir les résultats" : "Joueur suivant"}
      </button>
    </section>
  );
}

export default function GamePage() {
  const navigate = useNavigate();
  const game = useGameStore((s) => s.game);
  const launch = useGameStore((s) => s.launch);
  const reset = useGameStore((s) => s.reset);

  const phase = game?.phase;
  useEffect(() => {
    if (phase === "results") navigate("/qui-suis-je/results", { replace: true });
  }, [phase, navigate]);

  if (!game) return <Navigate to="/qui-suis-je" replace />;

  const player = game.players[game.playerIndex];

  function quit() {
    navigate("/qui-suis-je", { replace: true });
    reset();
  }

  return (
    <main className="page qsj">
      {/* Pas de porte pendant le décompte ni le tour : ceux qui font deviner
          touchent l'écran. */}
      {(game.phase === "ready" || game.phase === "recap") && (
        <ExitDoor message={LOST_GAME_MESSAGE} onQuit={quit} />
      )}
      <h1>Qui suis-je ?</h1>

      {game.phase === "ready" && (
        <section className="card">
          <p className="tp-team-label">
            Tour {game.turns.length + 1} sur {totalTurns(game)}
          </p>
          <h2>Au tour de {player}</h2>
          <p>
            Pose le téléphone devant toi, écran tourné vers les autres, et ne le regarde plus. Ils te
            font deviner et touchent « Trouvé » ou « Passé ».
          </p>
          <RotateHint />
          <button
            className="btn btn-primary btn-large"
            onClick={() => {
              unlockAudio();
              launch();
            }}
          >
            Je suis prêt
          </button>
        </section>
      )}

      {game.phase === "countdown" && <CountdownView game={game} />}
      {game.phase === "turn" && <TurnView game={game} />}
      {game.phase === "recap" && <RecapView game={game} />}
    </main>
  );
}

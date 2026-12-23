// Vue de l'animateur : toutes les réponses et leurs points, et les commandes de
// la manche.

import { useState } from "react";
import ConfirmDialog from "../../../hub/ConfirmDialog";
import {
  currentQuestion,
  isLastRound,
  isOut,
  otherTeam,
  roundSummary,
  type AnswerState,
} from "../lib/logic";
import { useGameStore } from "../store/gameStore";
import StatusPanel from "./StatusPanel";

const STATE_LABELS: Record<AnswerState, string> = {
  hidden: "masquée",
  scored: "révélée",
  shown: "révélée sans points",
};

export default function AnimatorView() {
  const game = useGameStore((s) => s.game)!;
  const designate = useGameStore((s) => s.designate);
  const reveal = useGameStore((s) => s.reveal);
  const wrong = useGameStore((s) => s.wrong);
  const revealRest = useGameStore((s) => s.revealRest);
  const next = useGameStore((s) => s.next);
  const undo = useGameStore((s) => s.undo);
  const end = useGameStore((s) => s.end);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const question = currentQuestion(game);
  const { phase, control, teams } = game;

  return (
    <>
      <StatusPanel game={game} />

      <section className="card">
        <p className="tp-team-label">
          Manche {game.roundIndex + 1} sur {game.questions.length}
        </p>
        <p className="tp-question-text">{question.text}</p>

        <div role="status" className="feo-instruction">
          {phase === "faceoff" && <p>Lis la question. Après le face-à-face, qui prend la main ?</p>}
          {phase === "play" && control !== null && (
            <p>
              {teams[control]} a la main. Touche la réponse donnée, ou compte une faute.
              {isOut(game, otherTeam(control)) &&
                ` ${teams[otherTeam(control)]} ne joue plus de la manche.`}
            </p>
          )}
          {phase === "steal" && control !== null && (
            <p>Vol : {teams[otherTeam(control)]} a une seule tentative.</p>
          )}
          {phase === "roundEnd" && <p>{roundSummary(game)}</p>}
        </div>

        {phase === "faceoff" && (
          <div className="feo-pair">
            <button type="button" className="btn btn-primary" onClick={() => designate(0)}>
              Main à {teams[0]}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => designate(1)}>
              Main à {teams[1]}
            </button>
          </div>
        )}

        <ol className="feo-answers">
          {question.answers.map((answer, i) => {
            const state = game.answers[i];
            const inactive = state !== "hidden" || phase === "faceoff";
            return (
              <li key={answer.text}>
                {/* aria-disabled : le bouton garde le focus clavier une fois touché. */}
                <button
                  type="button"
                  className={`feo-answer feo-slot-${state}`}
                  aria-disabled={inactive}
                  onClick={() => reveal(i)}
                >
                  <span className="feo-num">{i + 1}</span>
                  <span className="feo-slot-text">
                    {answer.text}
                    <small>{STATE_LABELS[state]}</small>
                  </span>
                  <span className="feo-points">{answer.points}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {phase === "play" && (
          <button type="button" className="btn btn-primary btn-large" onClick={wrong}>
            Réponse fausse : une faute
          </button>
        )}
        {phase === "steal" && (
          <button type="button" className="btn btn-primary btn-large" onClick={wrong}>
            Vol raté : pas au tableau
          </button>
        )}
        {phase === "roundEnd" && (
          <>
            {game.answers.includes("hidden") && (
              <button type="button" className="btn btn-secondary" onClick={revealRest}>
                Révéler les réponses restantes
              </button>
            )}
            <button type="button" className="btn btn-primary btn-large" onClick={next}>
              {isLastRound(game) ? "Voir les résultats" : "Manche suivante"}
            </button>
          </>
        )}
      </section>

      <div className="feo-pair">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={undo}
          disabled={game.history.length === 0}
        >
          Annuler la dernière action
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setConfirmEnd(true)}>
          Fin de la partie
        </button>
      </div>

      {confirmEnd && (
        <ConfirmDialog
          title="Terminer la partie ?"
          message={`Les résultats s'affichent. ${
            game.rule === "alternance"
              ? "Les points d'une manche non terminée ne sont pas comptés."
              : "La cagnotte d'une manche non terminée ne va à personne."
          }`}
          confirmLabel="Terminer"
          onConfirm={end}
          onCancel={() => setConfirmEnd(false)}
        />
      )}
    </>
  );
}

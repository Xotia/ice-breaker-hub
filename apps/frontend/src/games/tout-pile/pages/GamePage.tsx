// Page de jeu "Tout Pile" : machine à états locale d'une manche
// (question → réponse chiffrée → devinette +/-/= → révélation & score → question suivante).
// Aucun réseau : tout l'état vient du store Zustand local (voir store/gameStore.ts).

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import ExitDoor, { LOST_GAME_MESSAGE } from "../../../hub/ExitDoor";
import TeamBadge from "../components/TeamBadge";
import { pileRange, precisionLabel } from "../config/scoring";
import { addFlag } from "../lib/flags";
import { answeringTeamFor, otherTeam, useGameStore, type Call } from "../store/gameStore";

export default function GamePage() {
  const navigate = useNavigate();

  const teams = useGameStore((s) => s.teams);
  const currentQuestion = useGameStore((s) => s.currentQuestion);
  const phase = useGameStore((s) => s.phase);
  const startingTeam = useGameStore((s) => s.startingTeam);
  const roundIndex = useGameStore((s) => s.roundIndex);
  const answerGuess = useGameStore((s) => s.answerGuess);
  const outcome = useGameStore((s) => s.outcome);
  const submitAnswer = useGameStore((s) => s.submitAnswer);
  const submitCall = useGameStore((s) => s.submitCall);
  const nextQuestion = useGameStore((s) => s.nextQuestion);
  const reset = useGameStore((s) => s.reset);

  const [guessInput, setGuessInput] = useState("");
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagNote, setFlagNote] = useState("");
  const [flagged, setFlagged] = useState(false);

  const answeringTeam = answeringTeamFor(startingTeam, roundIndex);
  const guessingTeam = otherTeam(answeringTeam);

  if (!currentQuestion) {
    return (
      <main className="page">
        <h1>🎯 Tout Pile</h1>
        <p className="hint">Aucune partie en cours. Configurez une partie pour commencer.</p>
        <button className="btn btn-primary" onClick={() => navigate("/tout-pile")}>
          Retour à l'accueil
        </button>
      </main>
    );
  }

  function resetFlagUi() {
    setShowFlagForm(false);
    setFlagNote("");
    setFlagged(false);
  }

  function handleSubmitAnswer() {
    const n = Number(guessInput);
    if (guessInput.trim() === "" || Number.isNaN(n)) return;
    submitAnswer(n);
    setGuessInput("");
  }

  function handleSubmitCall(call: Call) {
    submitCall(call);
  }

  function handleNext() {
    nextQuestion();
    resetFlagUi();
  }

  function quit() {
    navigate("/tout-pile", { replace: true });
    reset();
  }

  function handleFinish() {
    navigate("/tout-pile/results");
  }

  function handleFlag() {
    if (!currentQuestion) return;
    addFlag({
      questionId: currentQuestion.id,
      questionText: currentQuestion.text,
      answer: currentQuestion.answer,
      note: flagNote.trim() || undefined,
    });
    setFlagged(true);
    setShowFlagForm(false);
    setFlagNote("");
  }

  return (
    <main className="page">
      <ExitDoor message={LOST_GAME_MESSAGE} onQuit={quit} />

      <div className="game-header">
        <h1>🎯 Tout Pile</h1>
        <div className="scoreboard-mini">
          <span className="score-chip">
            {teams.a.name || "Équipe A"} : {teams.a.score}
          </span>
          <span className="score-chip">
            {teams.b.name || "Équipe B"} : {teams.b.score}
          </span>
        </div>
      </div>

      <section className="card">
        <TeamBadge team={teams[answeringTeam]} label="Équipe qui répond" showScore={false} />
        <p className="tp-question-text">{currentQuestion.text}</p>
        <p className="tp-precision">{precisionLabel(currentQuestion)}</p>

        {phase === "question" && (
          <div className="field">
            <span>Réponse chiffrée</span>
            <input
              type="number"
              value={guessInput}
              placeholder="Nombre"
              onChange={(e) => setGuessInput(e.target.value)}
            />
            <button className="btn btn-primary" onClick={handleSubmitAnswer}>
              Valider
            </button>
          </div>
        )}

        {phase === "guessing" && (
          <>
            <p>
              Réponse donnée par {teams[answeringTeam].name || "l'équipe"} :{" "}
              <strong>{answerGuess}</strong>
            </p>
            <TeamBadge team={teams[guessingTeam]} label="Équipe qui devine" showScore={false} />
            <div className="tp-call-buttons">
              <button className="btn btn-secondary btn-large" onClick={() => handleSubmitCall("+")}>
                + Plus
              </button>
              <button className="btn btn-secondary btn-large" onClick={() => handleSubmitCall("=")}>
                = Pile
              </button>
              <button className="btn btn-secondary btn-large" onClick={() => handleSubmitCall("-")}>
                − Moins
              </button>
            </div>
          </>
        )}

        {phase === "reveal" && outcome && (
          <div className="tp-reveal-box">
            <p>
              Vraie réponse : <strong>{currentQuestion.answer}</strong>
            </p>
            {!currentQuestion.exact && (
              <p className="hint">
                Pile entre {pileRange(currentQuestion)[0]} et {pileRange(currentQuestion)[1]}
              </p>
            )}
            {currentQuestion.source && (
              <p>
                <a className="tp-source-link" href={currentQuestion.source} target="_blank" rel="noopener noreferrer">
                  🔗 Source
                </a>
              </p>
            )}
            <p>Réponse donnée : {answerGuess}</p>
            <p>
              {outcome.answererPile ? "🎯 Pile !" : "Pas pile."}{" "}
              {outcome.callCorrect ? "✅ Devinette correcte." : "❌ Devinette incorrecte."}
            </p>
            <p>
              Points gagnés ce tour : {teams.a.name || "Équipe A"} +{outcome.pointsA} ·{" "}
              {teams.b.name || "Équipe B"} +{outcome.pointsB}
            </p>
            <div className="btn-group">
              <button className="btn btn-primary" onClick={handleNext}>
                Question suivante
              </button>
              <button className="btn btn-ghost" onClick={handleFinish}>
                Terminer la partie
              </button>
            </div>
          </div>
        )}

        {(phase === "question" || phase === "reveal") &&
          (flagged ? (
            <p className="hint">Question signalée. Merci !</p>
          ) : showFlagForm ? (
            <div className="field">
              <span>Note (optionnel)</span>
              <input
                type="text"
                value={flagNote}
                placeholder="Ex : réponse obsolète"
                onChange={(e) => setFlagNote(e.target.value)}
              />
              <div className="btn-group">
                <button className="btn btn-primary" onClick={handleFlag}>
                  Confirmer le signalement
                </button>
                <button className="btn btn-ghost" onClick={() => setShowFlagForm(false)}>
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn-ghost" onClick={() => setShowFlagForm(true)}>
              🚩 Signaler
            </button>
          ))}
      </section>
    </main>
  );
}

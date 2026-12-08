import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../../../hub/AuthContext";
import { useGameStore } from "../store/gameStore";
import { useSocketEvents } from "../hooks/useSocketEvents";
import { connection, socket } from "../services/socket";
import ConnectionOverlay from "../../../hub/ConnectionOverlay";
import Timer from "../components/Timer";
import Buzzer from "../components/Buzzer";
import PlayerAvatar from "../../../components/shared/PlayerAvatar";

export default function GamePage() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { playerId, isHost } = useAuth();
  const {
    game,
    currentTurn,
    timerSeconds,
    buzzedPlayerId,
    activeBuzzId,
    hasPlayerBuzzed,
    scores,
    players,
    answerSeconds,
    lastCorrectAnswer,
    lastTurnWinnerId,
  } = useGameStore();
  const { setHasPlayerBuzzed } = useGameStore();

  const [answerInput, setAnswerInput] = useState("");
  useSocketEvents(sessionId ?? null);

  function revealCard() {
    if (!isHost || !sessionId || !playerId || !game) return;
    socket.emit("reveal-card", { sessionId, playerId, gameId: game.id });
  }

  function handleBuzz() {
    if (!sessionId || !playerId || !game || !currentTurn) return;
    if (hasPlayerBuzzed || buzzedPlayerId) return;
    setHasPlayerBuzzed(true);
    socket.emit("buzz", {
      sessionId,
      playerId,
      gameId: game.id,
      turnId: currentTurn.id,
    });
  }

  function submitAnswer() {
    if (
      !sessionId ||
      !playerId ||
      !game ||
      !activeBuzzId ||
      !answerInput.trim()
    )
      return;
    socket.emit("submit-answer", {
      sessionId,
      playerId,
      gameId: game.id,
      buzzId: activeBuzzId,
      answer: answerInput.trim(),
    });
    setAnswerInput("");
  }

  function leaveGame() {
    connection.leave();
    navigate("/fauxculte");
  }

  return (
    <div className="page game-page">
      <ConnectionOverlay connection={connection} />
      <div className="game-header">
        <span className="turn-indicator">
          Tour {(game?.currentTurnIndex ?? 0) + 1} / {game?.nbCards}
        </span>
        <div className="scoreboard-mini">
          {scores.map((s) => (
            <span key={s.playerId} className="score-chip">
              <PlayerAvatar avatar={s.avatar} size={16} /> {s.pseudo} :{" "}
              <strong>{s.score}</strong>
            </span>
          ))}
        </div>
        <button className="btn btn-ghost btn-leave" onClick={leaveGame}>
          🚪 Quitter
        </button>
      </div>

      <div className="game-body">
        {/* Card zone */}
        <div className="card card-zone">
          {!currentTurn && lastCorrectAnswer && (
            <div className="correct-answer-reveal">
              <p className="correct-answer-label">
                ✅ La bonne réponse était :
              </p>
              <p className="correct-answer-text">{lastCorrectAnswer}</p>
              <p className="correct-answer-winner">
                {lastTurnWinnerId
                  ? `🏆 ${players.find((p) => p.id === lastTurnWinnerId)?.pseudo ?? "?"}`
                  : "😔 Personne n'a trouvé"}
              </p>
            </div>
          )}
          {!currentTurn && isHost && game?.status !== "ended" && (
            <button className="btn btn-primary btn-large" onClick={revealCard}>
              🃏 Révéler la carte suivante
            </button>
          )}
          {!currentTurn && game?.status === "ended" && (
            <button
              className="btn btn-primary btn-large"
              onClick={() => navigate(`/fauxculte/session/${sessionId}/game/${game.id}/results`)}
            >
              🏆 Afficher le classement final
            </button>
          )}
          {!currentTurn && !isHost && !lastCorrectAnswer && game?.status !== "ended" && (
            <p className="waiting-msg">
              ⏳ En attente que le maître de jeu révèle la carte…
            </p>
          )}
          {!currentTurn && !isHost && lastCorrectAnswer && game?.status !== "ended" && (
            <p className="waiting-msg">⏳ En attente de la prochaine carte…</p>
          )}
          {currentTurn && (
            <>
              <h2 className="critique-title">🎬 Critique</h2>
              <p className="critique-text">{currentTurn.card?.critique}</p>
            </>
          )}
        </div>

        {/* Timer + Buzzer zone */}
        {currentTurn && (
          <div className="action-zone">
            <Timer seconds={timerSeconds} total={30} />

            <Buzzer
              disabled={hasPlayerBuzzed || !!buzzedPlayerId}
              onBuzz={handleBuzz}
              buzzedBy={buzzedPlayerId}
              currentPlayerId={playerId}
            />

            {/* Player answer input */}
            {buzzedPlayerId === playerId && (
              <div className="answer-zone">
                {answerSeconds !== null && (
                  <div className="answer-countdown">
                    ⏱ <strong>{answerSeconds}s</strong> pour répondre
                  </div>
                )}
                <div className="input-row">
                  <input
                    type="text"
                    placeholder="Titre du film…"
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && submitAnswer()}
                    autoFocus
                  />
                  <button className="btn btn-primary" onClick={submitAnswer}>
                    ✅ Répondre
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

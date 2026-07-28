import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hub/AuthContext";
import { getSocket, connect } from "../services/socket";
import { useGameStore, type Game, type Player, type Score, type Session, type Turn } from "../store/gameStore";

export function useSocketEvents(sessionId: string | null) {
  const navigate = useNavigate();
  const { playerId, setIsHost } = useAuth();

  useEffect(() => {
    if (!sessionId) return;
    const socket = getSocket();
    connect();

    socket.on("connect", () => {
      if (playerId && sessionId) {
        socket.emit("join-session", { playerId, sessionId });
      }
    });

    socket.on(
      "game-state-sync",
      (data: { session: Session; players: Player[]; isHost: boolean }) => {
        const { setSession, setPlayers } = useGameStore.getState();
        setSession(data.session);
        setPlayers(data.players);
        setIsHost(data.isHost);
      },
    );

    socket.on("player-joined", (data: { players: Player[] }) => {
      useGameStore.getState().setPlayers(data.players);
    });

    socket.on("player-left", (data: { playerId: string }) => {
      const { players, setPlayers } = useGameStore.getState();
      setPlayers(players.filter((p) => p.id !== data.playerId));
    });

    socket.on("config-updated", (data: { nbCards: number }) => {
      useGameStore.getState().setNbCards(data.nbCards);
    });

    socket.on("game-started", (data: { game: Game }) => {
      const { reset, setGame } = useGameStore.getState();
      reset();
      setGame(data.game);
      navigate(`/fauxculte/session/${sessionId}/game`);
    });

    socket.on("card-revealed", (data: { turn: Turn }) => {
      const {
        setCurrentTurn,
        setTimerSeconds,
        setBuzzedPlayer,
        setHasPlayerBuzzed,
        setPendingAnswer,
        setAnswerSeconds,
        setLastCorrectAnswer,
        setLastTurnWinnerId,
      } = useGameStore.getState();
      setCurrentTurn(data.turn);
      setTimerSeconds(30);
      setBuzzedPlayer(null, null);
      setHasPlayerBuzzed(false);
      setPendingAnswer(null);
      setAnswerSeconds(null);
      setLastCorrectAnswer(null);
      setLastTurnWinnerId(null);
    });

    socket.on("timer-tick", (data: { remaining: number }) => {
      useGameStore.getState().setTimerSeconds(data.remaining);
    });

    socket.on("timer-expired", () => {
      const {
        setCurrentTurn,
        setBuzzedPlayer,
        setHasPlayerBuzzed,
        setPendingAnswer,
        setAnswerSeconds,
      } = useGameStore.getState();
      setCurrentTurn(null);
      setBuzzedPlayer(null, null);
      setHasPlayerBuzzed(false);
      setPendingAnswer(null);
      setAnswerSeconds(null);
    });

    socket.on(
      "player-buzzed",
      (data: { playerId: string; buzzId: string; answerSeconds: number }) => {
        const { setBuzzedPlayer, setAnswerSeconds } = useGameStore.getState();
        setBuzzedPlayer(data.playerId, data.buzzId);
        setAnswerSeconds(data.answerSeconds);
      },
    );

    socket.on("answer-tick", (data: { remaining: number }) => {
      useGameStore.getState().setAnswerSeconds(data.remaining);
    });

    socket.on("answer-correct", (data: { playerId: string; scores: Score[] }) => {
      const {
        setScores,
        setCurrentTurn,
        setBuzzedPlayer,
        setPendingAnswer,
        setAnswerSeconds,
      } = useGameStore.getState();
      setScores(data.scores);
      setCurrentTurn(null);
      setBuzzedPlayer(null, null);
      setPendingAnswer(null);
      setAnswerSeconds(null);
    });

    socket.on("answer-wrong", () => {
      const { setBuzzedPlayer, setPendingAnswer, setAnswerSeconds } =
        useGameStore.getState();
      setBuzzedPlayer(null, null);
      setPendingAnswer(null);
      setAnswerSeconds(null);
    });

    socket.on(
      "turn-ended",
      (data: {
        turnId: string;
        winnerId: string | null;
        correctAnswer?: string;
      }) => {
        const {
          currentTurn,
          game,
          addEndedTurn,
          setGame,
          setLastCorrectAnswer,
          setLastTurnWinnerId,
        } = useGameStore.getState();
        if (currentTurn) {
          addEndedTurn({
            ...currentTurn,
            winnerId: data.winnerId ?? undefined,
            status: "ended",
          });
        }
        if (data.correctAnswer) {
          setLastCorrectAnswer(data.correctAnswer);
        }
        setLastTurnWinnerId(data.winnerId);
        if (game && game.currentTurnIndex + 1 < game.nbCards) {
          setGame({
            ...game,
            currentTurnIndex: game.currentTurnIndex + 1,
          });
        }
      },
    );

    socket.on("game-ended", (data: { gameId: string; scores: Score[] }) => {
      const { game, setFinalScores, setGame } = useGameStore.getState();
      setFinalScores(data.scores);
      if (game) setGame({ ...game, status: "ended" });
      // Don't navigate immediately — let the user see the last answer screen first
    });

    socket.on("error", (data: { message: string }) => {
      console.error("Socket error:", data.message);
    });

    return () => {
      socket.off("connect");
      socket.off("game-state-sync");
      socket.off("player-joined");
      socket.off("player-left");
      socket.off("config-updated");
      socket.off("game-started");
      socket.off("card-revealed");
      socket.off("timer-tick");
      socket.off("timer-expired");
      socket.off("player-buzzed");
      socket.off("answer-tick");
      socket.off("turn-ended");
      socket.off("game-ended");
      socket.off("error");
    };
  }, [sessionId, navigate, playerId, setIsHost]);
}

// Ce que partagent la salle d'attente et la manche : connexion, écoute du
// serveur et sortie.

import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../../hub/AuthContext";
import { connection, socket } from "../services/socket";
import { useGameStore, type View } from "../store/gameStore";

export function useRoom() {
  const { id: sessionId = "" } = useParams<{ id: string }>();
  const { playerId } = useAuth();
  const navigate = useNavigate();
  const stored = useGameStore((s) => s.view);

  useEffect(() => {
    const onView = (view: View) => useGameStore.getState().setView(view);
    const onError = ({ message }: { message: string }) =>
      useGameStore.getState().setError(message);
    socket.on("game-state-sync", onView);
    socket.on("error", onError);
    return () => {
      socket.off("game-state-sync", onView);
      socket.off("error", onError);
    };
  }, []);

  useEffect(() => {
    if (!playerId || !sessionId) {
      navigate("/devine-tete");
      return;
    }
    connection.enter(playerId, sessionId);
  }, [playerId, sessionId, navigate]);

  function leave() {
    navigate("/devine-tete");
    connection.leave();
    useGameStore.getState().reset();
  }

  // L'état d'une autre partie, resté en mémoire, ne s'affiche pas.
  const view = stored?.sessionId === sessionId ? stored : null;
  const isHost = !!view && view.hostPlayerId === view.you;

  return { sessionId, view, isHost, leave };
}

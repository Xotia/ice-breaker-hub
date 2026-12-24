import { useState } from "react";
import ConfirmDialog from "../../../hub/ConfirmDialog";
import { EndGameControl, LeaveGameDoor } from "../../../hub/GameExitControls";
import GameTitle from "../../../hub/GameTitle";
import EndedScreen from "../components/EndedScreen";
import NameScreen from "../components/NameScreen";
import Recap from "../components/Recap";
import RoomNotices from "../components/RoomNotices";
import Settings from "../components/Settings";
import { useRoom } from "../hooks/useRoom";
import { useWakeLock } from "../hooks/useWakeLock";
import { connection, socket } from "../services/socket";

export default function GamePage() {
  const { sessionId, view, isHost, leave } = useRoom();
  const canSleep = useWakeLock();
  const [ending, setEnding] = useState(false);

  if (view?.ended) return <EndedScreen view={view} onLeave={leave} />;

  const loading = !view || view.phase === "lobby";

  return (
    <main className="page">
      <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={leave} />
      <RoomNotices />
      <GameTitle game="devine-tete">Devine tête</GameTitle>

      {loading && <p className="hint">Chargement de la partie…</p>}

      {view?.phase === "round" && (
        <>
          {view.me ? (
            <NameScreen key={view.round} view={view} />
          ) : (
            <p className="card">Une manche est en cours. Vous jouerez à la suivante.</p>
          )}
          <p className="hint" role="status">
            {view.progress.found} sur {view.progress.total} ont trouvé
          </p>
          {canSleep && <p className="hint">Gardez l'écran allumé : touchez-le de temps en temps.</p>}
          {isHost && (
            <button type="button" className="btn btn-secondary" onClick={() => setEnding(true)}>
              Terminer la manche
            </button>
          )}
          {ending && (
            <ConfirmDialog
              title="Terminer la manche ?"
              message="Ceux qui n'ont pas trouvé ne marquent rien."
              confirmLabel="Oui, terminer"
              onConfirm={() => {
                setEnding(false);
                socket.emit("end-round", { round: view.round });
              }}
              onCancel={() => setEnding(false)}
            />
          )}
        </>
      )}

      {view?.phase === "recap" && (
        <>
          <Recap view={view} />
          {isHost ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={view.players.length < 2}
                onClick={() => socket.emit("start-round", { round: view.round })}
              >
                Manche suivante
              </button>
              {view.players.length < 2 && <p className="hint">Il faut au moins 2 joueurs.</p>}
              <Settings view={view} editable />
            </>
          ) : (
            <p className="hint">L'hôte lance la manche suivante.</p>
          )}
        </>
      )}

      <div className="lobby-footer">
        {isHost && !loading && (
          <EndGameControl
            connection={connection}
            sessionId={sessionId}
            message="Tous les joueurs verront le classement final. Les points déjà marqués sont gardés."
          />
        )}
      </div>
    </main>
  );
}

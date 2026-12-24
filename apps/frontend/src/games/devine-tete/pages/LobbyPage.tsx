import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import PlayerAvatar from "../../../components/shared/PlayerAvatar";
import { EndGameControl, LeaveGameDoor } from "../../../hub/GameExitControls";
import GameTitle from "../../../hub/GameTitle";
import InvitePanel from "../../../hub/InvitePanel";
import EndedScreen from "../components/EndedScreen";
import RoomNotices from "../components/RoomNotices";
import Settings from "../components/Settings";
import { useRoom } from "../hooks/useRoom";
import { useWakeLock } from "../hooks/useWakeLock";
import { connection, socket } from "../services/socket";

export default function LobbyPage() {
  const { sessionId, view, isHost, leave } = useRoom();
  const navigate = useNavigate();
  const canSleep = useWakeLock();
  const started = !!view && view.phase !== "lobby" && !view.ended;

  useEffect(() => {
    if (started) navigate(`/devine-tete/session/${sessionId}/game`);
  }, [started, sessionId, navigate]);

  if (view?.ended) return <EndedScreen view={view} onLeave={leave} />;

  const players = view?.players ?? [];

  return (
    <main className="page">
      <LeaveGameDoor connection={connection} sessionId={sessionId} onLeft={leave} />
      <RoomNotices />
      <GameTitle game="devine-tete">Devine tête</GameTitle>
      <p className="tagline">Salle d'attente</p>

      <InvitePanel gamePath="/devine-tete" code={sessionId} />

      <section className="card">
        <span className="field-label">Joueurs ({players.length})</span>
        <ul className="dt-players">
          {players.map((p) => (
            <li key={p.playerId}>
              <PlayerAvatar avatar={p.avatar} size={28} />
              <span>
                {p.pseudo}
                {p.playerId === view?.you && " (vous)"}
                {p.playerId === view?.hostPlayerId && " · hôte"}
                {!p.connected && " · déconnecté"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {view && <Settings view={view} editable={isHost} />}

      {canSleep && (
        <p className="hint">
          Votre téléphone peut se mettre en veille pendant la manche : allongez son délai de
          verrouillage automatique, ou touchez l'écran de temps en temps.
        </p>
      )}

      {isHost ? (
        <>
          <button
            type="button"
            className="btn btn-primary"
            disabled={players.length < 2}
            onClick={() => socket.emit("start-round", { round: view?.round })}
          >
            Lancer la partie
          </button>
          {players.length < 2 && <p className="hint">Il faut au moins 2 joueurs.</p>}
        </>
      ) : (
        <p className="hint">L'hôte choisit les catégories et lance la partie.</p>
      )}

      <div className="lobby-footer">
        {isHost && <EndGameControl connection={connection} sessionId={sessionId} />}
      </div>
    </main>
  );
}

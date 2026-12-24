import type { ReactNode } from "react";
import { DayScreen } from "./components/DayScreen";
import { ExitDoor } from "./components/ExitDoor";
import { GameOverScreen } from "./components/GameOverScreen";
import { GameRules } from "./components/GameRules";
import { HomeScreen } from "./components/HomeScreen";
import { LobbyScreen } from "./components/LobbyScreen";
import { NightScreen } from "./components/NightScreen";
import { RoleScreen } from "./components/RoleScreen";
import { useRoom } from "./hooks/useRoom";
import { useNightSounds } from "./hooks/useNightSounds";
import { unlockAudio } from "../../../frontend/src/lib/chrono";

export default function App() {
  const {
    room,
    error,
    role,
    playerId,
    resuming,
    createRoom,
    joinRoom,
    leaveRoom,
    startGame,
    setNightSeconds,
    setReady,
    passWord,
    markWordFound,
    markWordWrong,
    checkWord,
    submitRecount,
    nextRound,
    rematch,
    forceDrop,
  } = useRoom();

  const isHost = room?.players.some((p) => p.id === playerId && p.isHost) ?? false;

  useNightSounds(room, playerId);

  const screenKey = getScreenKey(room);

  let screen: ReactNode;
  if (resuming && !room) {
    screen = (
      <p className="app__resuming" data-testid="app-resuming">
        Reconnexion en cours...
      </p>
    );
  } else if (!room) {
    screen = <HomeScreen error={error} onCreate={createRoom} onJoin={joinRoom} />;
  } else if (room.status === "lobby") {
    screen = (
      <LobbyScreen
        room={room}
        isHost={isHost}
        error={error}
        onStart={startGame}
        onNightSeconds={setNightSeconds}
        onForceDrop={forceDrop}
      />
    );
  } else if (room.status === "in-progress" && !room.night) {
    screen = <RoleScreen room={room} role={role} myId={playerId} onReady={setReady} />;
  } else if (room.status === "in-progress" && room.night && !room.day) {
    screen = (
      <NightScreen
        room={room}
        role={role}
        myId={playerId}
        isHost={isHost}
        onPass={passWord}
        onMarkFound={markWordFound}
        onMarkWrong={markWordWrong}
        onForceDrop={forceDrop}
      />
    );
  } else if (room.status === "in-progress" && room.day) {
    screen = (
      <DayScreen
        room={room}
        myId={playerId}
        isHost={isHost}
        onCheckWord={checkWord}
        onSubmitRecount={submitRecount}
        onNextRound={nextRound}
        onForceDrop={forceDrop}
      />
    );
  } else if (room.status === "finished") {
    screen = (
      <GameOverScreen
        room={room}
        isHost={isHost}
        error={error}
        onRematch={rematch}
      />
    );
  } else {
    screen = null;
  }

  return (
    // Any tap unlocks sound (required by iOS), well before the night starts.
    <div className="app" onClickCapture={unlockAudio}>
      <div className="app__container">
        {!room && !resuming && (
          <button
            type="button"
            className="button button--back-hub"
            onClick={() => window.location.assign("/")}
          >
            ← Retour aux jeux
          </button>
        )}
        {room && <ExitDoor onQuit={leaveRoom} />}
        {/* Règles sur l'accueil et en salle d'attente : la fenêtre disparaît au lancement. */}
        <div className="app__title-row">
          <h1 className="app__title">When I Dream</h1>
          {(room ? room.status === "lobby" : !resuming) && <GameRules />}
        </div>

        {/* Keying on the screen identity remounts this wrapper on every screen switch, which
            re-triggers the `.screen-transition` entrance animation defined in index.css. */}
        <div className="screen-transition" key={screenKey}>
          {screen}
        </div>
      </div>
    </div>
  );
}

/** Identifies which top-level screen is showing, so App can key its transition wrapper and
 *  replay the fade/slide animation whenever the active screen changes. */
function getScreenKey(room: ReturnType<typeof useRoom>["room"]): string {
  if (!room) return "home";
  if (room.status === "lobby") return "lobby";
  if (room.status === "in-progress" && !room.night) return "role";
  if (room.status === "in-progress" && room.night && !room.day) return "night";
  if (room.status === "in-progress" && room.day) return "day";
  if (room.status === "finished") return "gameover";
  return "unknown";
}

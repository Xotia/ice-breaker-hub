import { computeGameRanking, type Room } from "@when-i-dream/shared";

interface GameOverScreenProps {
  room: Room;
  isHost: boolean;
  error: string | null;
  onRematch: () => void;
  onLeave: () => void;
}

/** Joins names with commas and a final "et", e.g. "X, Y et Z" (French list style). */
function joinNames(names: string[]): string {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

function scoreOf(room: Room, player: { id: string }): number {
  return room.scores[player.id] ?? 0;
}

export function GameOverScreen({ room, isHost, error, onRematch, onLeave }: GameOverScreenProps) {
  const { ranking, winnerIds } = computeGameRanking(room);
  const winnerSet = new Set(winnerIds);
  const winners = ranking.filter((player) => winnerSet.has(player.id));
  const winnerNames = winners.map((player) => player.name);

  const victoryMessage =
    winners.length > 1
      ? `Victoire partagée entre ${joinNames(winnerNames)} !`
      : `${winnerNames[0] ?? ""} remporte la partie !`;

  return (
    <div className="gameover">
      <h2 className="gameover__heading">Partie terminée</h2>
      <p className="gameover__victory">{victoryMessage}</p>

      <ul className="gameover__ranking">
        {ranking.map((player) => {
          const isWinner = winnerSet.has(player.id);
          return (
            <li
              key={player.id}
              className={
                isWinner
                  ? "gameover__ranking-item gameover__ranking-item--winner"
                  : "gameover__ranking-item"
              }
            >
              <span>{player.name}</span>
              <span>{scoreOf(room, player)}</span>
            </li>
          );
        })}
      </ul>

      {error && (
        <p className="lobby__error" role="alert">
          {error}
        </p>
      )}

      {isHost && (
        <button type="button" className="button button--primary" onClick={onRematch}>
          Rejouer
        </button>
      )}

      <button type="button" className="button button--ghost" onClick={onLeave}>
        Quitter la partie
      </button>
    </div>
  );
}

// Classement des joueurs, égalités comprises (rangs calculés par le serveur).
// L'animateur n'y figure pas.

import type { IBlindTestScore, IPlayer } from '@blind-test/shared';

interface Props {
  scores: IBlindTestScore[];
  players: IPlayer[];
  /** Joueur courant : sa ligne est mise en évidence. */
  currentPlayerId?: string | null;
  title?: string;
}

export default function Scoreboard({
  scores,
  players,
  currentPlayerId,
  title = 'Classement',
}: Props) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const topScore = scores.length > 0 ? scores[0].points : 0;

  return (
    <section className="card scoreboard">
      <h2 className="vote-title">{title}</h2>
      <ol className="scoreboard-list">
        {scores.map((row) => {
          const player = byId.get(row.playerId);
          const isLeader = topScore > 0 && row.points === topScore;
          const isMe = row.playerId === currentPlayerId;
          return (
            <li
              key={row.playerId}
              className={`scoreboard-row${isLeader ? ' scoreboard-leader' : ''}${
                isMe ? ' scoreboard-me' : ''
              }`}
            >
              <span className="scoreboard-rank">{row.rank}</span>
              <span className="scoreboard-avatar" aria-hidden="true">
                {player?.avatar || '🙂'}
              </span>
              <span className="scoreboard-pseudo">
                {player?.pseudo ?? 'Joueur parti'}
                {isMe && <span className="player-you"> (vous)</span>}
              </span>
              <span className="scoreboard-points">
                {row.points} pt{row.points > 1 ? 's' : ''}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

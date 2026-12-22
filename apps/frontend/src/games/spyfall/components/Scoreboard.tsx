// Classement cumulé de la session (points accumulés de manche en manche).
//
// Le backend fait autorité sur les points (`getScores`) et renvoie déjà la liste
// triée par points décroissants ; on re-trie défensivement côté client. Les joueurs
// sans ligne de score (0 point) sont inclus pour un classement complet.

import type { IPlayer, ISpyfallScore } from '@spyfall/shared';
import { rang } from '../../../components/shared/rang';

interface Props {
  scores: ISpyfallScore[];
  players: IPlayer[];
  /** Joueur courant : sa ligne est mise en évidence. */
  currentPlayerId?: string | null;
}

interface Row {
  playerId: string;
  pseudo: string;
  avatar: string;
  points: number;
}

export default function Scoreboard({ scores, players, currentPlayerId }: Props) {
  const pointsByPlayer = new Map(scores.map((s) => [s.playerId, s.points]));

  // Une ligne par joueur présent (0 point si pas encore de score enregistré).
  const rows: Row[] = players
    .map((p) => ({
      playerId: p.id,
      pseudo: p.pseudo,
      avatar: p.avatar || '🙂',
      points: pointsByPlayer.get(p.id) ?? 0,
    }))
    .sort((a, b) => b.points - a.points);

  const topScore = rows.length > 0 ? rows[0].points : 0;

  return (
    <section className="card scoreboard">
      <h2 className="vote-title">Classement</h2>
      <ol className="scoreboard-list">
        {rows.map((row) => {
          const isLeader = topScore > 0 && row.points === topScore;
          const isMe = row.playerId === currentPlayerId;
          return (
            <li
              key={row.playerId}
              className={`scoreboard-row${isLeader ? ' scoreboard-leader' : ''}${
                isMe ? ' scoreboard-me' : ''
              }`}
            >
              <span className="scoreboard-rank">{rang(rows, row.points)}</span>
              <span className="scoreboard-avatar" aria-hidden="true">
                {row.avatar}
              </span>
              <span className="scoreboard-pseudo">
                {row.pseudo}
                {isMe && <span className="player-you"> (vous)</span>}
                {isLeader && <span className="scoreboard-crown" aria-hidden="true"> 👑</span>}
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

// Écran du Roi : classer tous les autres joueurs, du premier au dernier,
// selon le thème secret. Déplacement par boutons « Monter » / « Descendre »
// (zones tactiles de 44 px), sans glisser-déposer.

import { useState } from 'react';
import { RankKingEvents, type IPlayer } from '@rank-king/shared';
import { socket } from '../services/socket';

interface Props {
  roundId: string;
  theme: string;
  /** Les autres joueurs (le Roi exclu), dans l'ordre d'arrivée. */
  players: IPlayer[];
}

/** Garde l'ordre choisi, retire les partis et ajoute les arrivants en dernier. */
function mergeOrder(order: string[], players: IPlayer[]): string[] {
  const present = new Set(players.map((p) => p.id));
  const kept = order.filter((id) => present.has(id));
  const added = players.map((p) => p.id).filter((id) => !kept.includes(id));
  return [...kept, ...added];
}

export default function RankingPanel({ roundId, theme, players }: Props) {
  const [chosen, setOrder] = useState<string[]>(() => players.map((p) => p.id));
  const [sent, setSent] = useState(false);
  // Départs et arrivées pendant le classement sont répercutés à l'affichage.
  const order = mergeOrder(chosen, players);

  const byId = new Map(players.map((p) => [p.id, p]));

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  }

  function submit() {
    setSent(true);
    socket.emit(RankKingEvents.SUBMIT_RANKING, { roundId, ranking: order });
  }

  return (
    <section className="card rk-ranking">
      <span className="field-label">Vous êtes le Roi · thème secret</span>
      <p className="rk-theme" data-testid="theme">
        {theme}
      </p>
      <p className="hint">
        Classez tous les autres joueurs, du premier (en haut) au dernier. Les
        autres devront deviner votre thème d'après ce classement.
      </p>
      <ol className="rk-rank-list">
        {order.map((id, index) => {
          const player = byId.get(id);
          if (!player) return null;
          return (
            <li key={id} className="rk-rank-row">
              <span className="rk-rank-pos">{index + 1}</span>
              <span className="player-avatar" aria-hidden="true">
                {player.avatar || '🙂'}
              </span>
              <span className="rk-rank-name">{player.pseudo}</span>
              <button
                type="button"
                className="btn btn-ghost rk-move"
                aria-label={`Monter ${player.pseudo}`}
                disabled={index === 0 || sent}
                onClick={() => move(index, -1)}
              >
                ▲
              </button>
              <button
                type="button"
                className="btn btn-ghost rk-move"
                aria-label={`Descendre ${player.pseudo}`}
                disabled={index === order.length - 1 || sent}
                onClick={() => move(index, 1)}
              >
                ▼
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="btn btn-primary"
        onClick={submit}
        disabled={sent || order.length === 0}
      >
        Valider le classement
      </button>
    </section>
  );
}

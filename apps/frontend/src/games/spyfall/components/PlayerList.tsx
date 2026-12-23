// Liste des joueurs d'une session (avatar + pseudo, badge hôte).
// Réutilisée dans le lobby, et prévue pour d'autres écrans (vote, résultats).

import type { IPlayer } from '@spyfall/shared';

interface Props {
  players: IPlayer[];
  /** Joueur courant : marqué « (vous) » dans la liste. */
  currentPlayerId?: string | null;
  /** Pendant la discussion : les autres joueurs se marquent « suspect ». */
  suspects?: string[];
  onToggleSuspect?: (playerId: string) => void;
  /** Joueurs éliminés de la manche : signalés, et plus à soupçonner. */
  eliminated?: string[];
}

export default function PlayerList({
  players,
  currentPlayerId,
  suspects = [],
  onToggleSuspect,
  eliminated = [],
}: Props) {
  if (players.length === 0) {
    return <p className="player-list-empty">En attente de joueurs…</p>;
  }

  return (
    <ul className="player-list">
      {players.map((player) => {
        const out = eliminated.includes(player.id);
        const content = (
          <>
            <span className="player-avatar" aria-hidden="true">
              {player.avatar || '🙂'}
            </span>
            <span className="player-pseudo">
              {player.pseudo}
              {player.id === currentPlayerId && (
                <span className="player-you"> (vous)</span>
              )}
            </span>
            {player.isHost && <span className="player-badge">Hôte</span>}
            {out && <span className="suspect-tag">Éliminé</span>}
          </>
        );
        if (!onToggleSuspect || player.id === currentPlayerId || out) {
          return (
            <li key={player.id} className="player-item">
              {content}
            </li>
          );
        }
        const suspected = suspects.includes(player.id);
        return (
          <li key={player.id} className="player-item player-item-markable">
            <button
              type="button"
              className="player-mark"
              aria-label={`Suspect : ${player.pseudo}`}
              aria-pressed={suspected}
              onClick={() => onToggleSuspect(player.id)}
            >
              {content}
              <span className="suspect-tag">{suspected ? '🔎 Suspect' : 'Marquer'}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

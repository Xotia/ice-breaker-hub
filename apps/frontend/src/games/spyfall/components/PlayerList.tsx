// Liste des joueurs d'une session (avatar + pseudo, badge hôte).
// Réutilisée dans le lobby, et prévue pour d'autres écrans (vote, résultats).

import type { IPlayer } from '@spyfall/shared';

interface Props {
  players: IPlayer[];
  /** Joueur courant : marqué « (vous) » dans la liste. */
  currentPlayerId?: string | null;
}

export default function PlayerList({ players, currentPlayerId }: Props) {
  if (players.length === 0) {
    return <p className="player-list-empty">En attente de joueurs…</p>;
  }

  return (
    <ul className="player-list">
      {players.map((player) => (
        <li key={player.id} className="player-item">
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
        </li>
      ))}
    </ul>
  );
}

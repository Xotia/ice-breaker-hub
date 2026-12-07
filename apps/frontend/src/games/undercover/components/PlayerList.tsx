// Liste des joueurs d'une session (avatar + pseudo, badge hôte, badge éliminé).
// Réutilisée dans le lobby et les écrans de jeu.

import type { IPlayer } from '@undercover/shared';

interface Props {
  players: IPlayer[];
  /** Joueur courant : marqué « (vous) » dans la liste. */
  currentPlayerId?: string | null;
  /** Joueurs éliminés de la manche en cours (grisés, badge dédié). */
  eliminatedPlayerIds?: readonly string[];
}

export default function PlayerList({
  players,
  currentPlayerId,
  eliminatedPlayerIds = [],
}: Props) {
  if (players.length === 0) {
    return <p className="player-list-empty">En attente de joueurs…</p>;
  }

  return (
    <ul className="player-list">
      {players.map((player) => {
        const eliminated = eliminatedPlayerIds.includes(player.id);
        return (
          <li
            key={player.id}
            className={`player-item${eliminated ? ' player-item-eliminated' : ''}`}
          >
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
            {eliminated && (
              <span className="player-badge player-badge-eliminated">
                Éliminé
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Liste des personnes d'une session (avatar + pseudo, badges animateur et hôte).

import type { IPlayer } from '@blind-test/shared';

interface Props {
  players: IPlayer[];
  /** Joueur courant : marqué « (vous) » dans la liste. */
  currentPlayerId?: string | null;
  animatorId?: string | null;
}

export default function PlayerList({
  players,
  currentPlayerId,
  animatorId,
}: Props) {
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
          {player.id === animatorId && (
            <span className="player-badge">Animateur</span>
          )}
          {player.isHost && <span className="player-badge">Hôte</span>}
          {!player.socketId && (
            <span className="player-badge">Déconnecté</span>
          )}
        </li>
      ))}
    </ul>
  );
}

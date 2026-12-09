// Phase DESCRIPTION : les indices se donnent à voix haute. Le panneau affiche
// l'ordre de parole (`turnOrder`, joueurs éliminés ou partis ignorés) et, pour l'hôte,
// le bouton « Passer au vote » : seul moyen de faire avancer la phase. L'hôte
// le garde même éliminé (le serveur n'exige que d'être l'hôte). Aucune saisie.

import { UndercoverEvents, type IPlayer } from '@undercover/shared';
import { socket } from '../services/socket';

interface Props {
  players: IPlayer[];
  roundId: string;
  turnNumber: number;
  turnOrder: readonly string[];
  eliminatedPlayerIds: readonly string[];
  isEliminated: boolean;
  isHost: boolean;
}

export default function DescriptionPanel({
  players,
  roundId,
  turnNumber,
  turnOrder,
  eliminatedPlayerIds,
  isEliminated,
  isHost,
}: Props) {
  const eliminatedSet = new Set(eliminatedPlayerIds);

  const playerName = (id: string) =>
    players.find((p) => p.id === id)?.pseudo ?? 'Joueur inconnu';
  const playerAvatar = (id: string) =>
    players.find((p) => p.id === id)?.avatar || '🙂';

  function handleSkipToVote() {
    socket.emit(UndercoverEvents.SKIP_TO_VOTE, { roundId });
  }

  return (
    <section className="card description-panel">
      <h2 className="vote-title">Tour {turnNumber} — Indices</h2>

      <ul className="player-list">
        {turnOrder
          .filter(
            (id) =>
              !eliminatedSet.has(id) && players.some((p) => p.id === id),
          )
          .map((id) => (
            <li key={id} className="player-item">
              <span className="player-avatar" aria-hidden="true">
                {playerAvatar(id)}
              </span>
              <span className="player-pseudo">{playerName(id)}</span>
            </li>
          ))}
      </ul>

      {isEliminated ? (
        <p className="hint">Vous êtes éliminé : observez la partie.</p>
      ) : (
        <p className="hint">
          Décrivez votre mot à voix haute, dans l'ordre ci-dessus.
        </p>
      )}
      {isHost && (
        <button className="btn btn-primary" onClick={handleSkipToVote}>
          Passer au vote
        </button>
      )}
    </section>
  );
}

// Phase VOTE : chaque joueur (non éliminé) désigne le suspect qu'il pense être
// un infiltré.
//
// - Grille des joueurs non éliminés cliquables (on ne peut pas voter pour soi
//   ni pour un joueur déjà éliminé).
// - Le vote est ré-émis à chaque nouveau clic (le serveur écrase le précédent).
// - La progression (« 3/5 ont voté ») vient de `VOTE_UPDATE` ; les choix
//   restent masqués (on sait QUI a voté, pas POUR QUI).
// - Résolution 100% automatique côté serveur dès que tous les joueurs actifs
//   connectés ont voté : pas de bouton « clore le vote » côté hôte
//   (contrairement à Spyfall, qui a un événement de résolution manuelle — le
//   contrat Undercover n'en expose pas).

import { useState } from 'react';
import { UndercoverEvents, type IPlayer } from '@undercover/shared';
import { socket } from '../services/socket';
import type { VoteState } from '../store/gameStore';

interface Props {
  players: IPlayer[];
  currentPlayerId: string;
  roundId: string;
  turnNumber: number;
  voteState: VoteState;
  eliminatedPlayerIds: readonly string[];
  isEliminated: boolean;
}

export default function VotePanel({
  players,
  currentPlayerId,
  roundId,
  turnNumber,
  voteState,
  eliminatedPlayerIds,
  isEliminated,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const eliminatedSet = new Set(eliminatedPlayerIds);
  const activePlayers = players.filter((p) => !eliminatedSet.has(p.id));
  const candidates = activePlayers.filter((p) => p.id !== currentPlayerId);
  const hasVoted = voteState.hasVoted.includes(currentPlayerId);

  function handleVote(votedPlayerId: string) {
    setSelectedId(votedPlayerId);
    socket.emit(UndercoverEvents.CAST_VOTE, {
      roundId,
      turnNumber,
      votedPlayerId,
    });
  }

  return (
    <section className="card vote-panel">
      <h2 className="vote-title">Qui est un infiltré ?</h2>

      {isEliminated ? (
        <p className="hint">Vous êtes éliminé : observez le vote.</p>
      ) : (
        <>
          <p className="hint">
            {hasVoted
              ? 'Vote enregistré. Vous pouvez encore le changer.'
              : 'Cliquez sur le joueur que vous suspectez.'}
          </p>

          <div className="vote-grid">
            {candidates.map((player) => (
              <button
                key={player.id}
                type="button"
                className={`vote-option${selectedId === player.id ? ' vote-option-selected' : ''}`}
                onClick={() => handleVote(player.id)}
              >
                <span className="vote-avatar" aria-hidden="true">
                  {player.avatar || '🙂'}
                </span>
                <span className="vote-pseudo">{player.pseudo}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <p className="vote-progress">
        {voteState.hasVoted.length}/{activePlayers.length} ont voté
      </p>
    </section>
  );
}

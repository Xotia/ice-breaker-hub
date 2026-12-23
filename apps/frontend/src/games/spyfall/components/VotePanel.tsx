// Phase de vote : chaque joueur désigne le suspect qu'il pense être l'imposteur.
//
// - Grille des joueurs cliquables (on ne peut pas voter pour soi-même).
// - Le vote est ré-émis à chaque nouveau clic (le serveur écrase le précédent).
// - La progression (« 3/5 ont voté ») vient de `vote-update` ; les choix restent
//   masqués (on ne sait pas POUR QUI chacun a voté, seulement QUI a voté).
// - La résolution est automatique quand tout le monde a voté ; l'hôte peut aussi
//   la forcer manuellement.

import { useState } from 'react';
import { SpyfallEvents, type IPlayer } from '@spyfall/shared';
import { socket } from '../services/socket';
import type { VoteState } from '../store/gameStore';

interface Props {
  players: IPlayer[];
  currentPlayerId: string;
  roundId: string;
  isHost: boolean;
  voteState: VoteState;
  /** Repères posés pendant la discussion, rappelés sans voter à leur place. */
  suspects: string[];
  /** Un éliminé ne vote plus et ne peut plus être désigné. */
  eliminated: string[];
}

export default function VotePanel({
  players,
  currentPlayerId,
  roundId,
  isHost,
  voteState,
  suspects,
  eliminated,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const voters = players.filter((p) => !eliminated.includes(p.id));
  const out = eliminated.includes(currentPlayerId);
  const candidates = out ? [] : voters.filter((p) => p.id !== currentPlayerId);
  const hasVoted = voteState.hasVoted.includes(currentPlayerId);

  function handleVote(votedPlayerId: string) {
    setSelectedId(votedPlayerId);
    socket.emit(SpyfallEvents.CAST_VOTE, { roundId, votedPlayerId });
  }

  function handleResolve() {
    socket.emit(SpyfallEvents.RESOLVE_VOTES, { roundId });
  }

  return (
    <section className="card vote-panel">
      <h2 className="vote-title">Qui est l'imposteur ?</h2>
      <p className="hint">
        {out
          ? 'Vous ne votez plus. Attendez le résultat.'
          : hasVoted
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
            {suspects.includes(player.id) && <span className="suspect-tag">🔎 Suspect</span>}
          </button>
        ))}
      </div>

      <p className="vote-progress">
        {voteState.hasVoted.length}/{voters.length} ont voté
      </p>

      {isHost && (
        <button className="btn btn-small" onClick={handleResolve}>
          Clore le vote maintenant
        </button>
      )}
    </section>
  );
}

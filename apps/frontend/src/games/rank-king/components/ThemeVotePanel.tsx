// Phase de vote : le classement du Roi, montré sans le thème, puis les 4
// propositions. Le vote peut être changé jusqu'à la clôture.

import { RankKingEvents, type IRankKingRoundView } from '@rank-king/shared';
import { socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';
import Countdown from './Countdown';

interface Props {
  round: IRankKingRoundView;
  isKing: boolean;
  kingPseudo: string;
  voterCount: number;
  theme: string | null;
}

export default function ThemeVotePanel({
  round,
  isKing,
  kingPseudo,
  voterCount,
  theme,
}: Props) {
  function handleVote(optionIndex: number) {
    useGameStore.getState().setMyVote(optionIndex);
    socket.emit(RankKingEvents.CAST_VOTE, { roundId: round.id, optionIndex });
  }

  return (
    <>
      <section className="card">
        <span className="field-label">
          Classement de {kingPseudo}, du premier au dernier
        </span>
        <ol className="rk-rank-list">
          {round.ranking?.map((entry, index) => (
            <li key={entry.playerId} className="rk-rank-row">
              <span className="rk-rank-pos">{index + 1}</span>
              <span className="player-avatar" aria-hidden="true">
                {entry.avatar || '🙂'}
              </span>
              <span className="rk-rank-name">{entry.pseudo}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card vote-panel">
        <h2 className="vote-title">Quel était le thème ?</h2>
        <Countdown key={round.voteEndsAt} endsAt={round.voteEndsAt} />
        {isKing ? (
          <p className="hint">
            Les joueurs cherchent votre thème{theme ? ` : « ${theme} »` : ''}.
          </p>
        ) : (
          <>
            <p className="hint">
              {round.myVote === null
                ? 'Choisissez le thème que le Roi avait en tête.'
                : 'Vote enregistré. Vous pouvez encore le changer.'}
            </p>
            <div className="rk-options">
              {round.options?.map((option, index) => (
                <button
                  key={option}
                  type="button"
                  className={`rk-option${round.myVote === index ? ' rk-option-selected' : ''}`}
                  aria-pressed={round.myVote === index}
                  onClick={() => handleVote(index)}
                >
                  {option}
                </button>
              ))}
            </div>
          </>
        )}
        <p className="vote-progress">
          {round.hasVoted.length}/{voterCount} ont voté
        </p>
      </section>
    </>
  );
}

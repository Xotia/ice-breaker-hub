// Phase de vote : le classement du Roi, montré sans le thème, puis les 4
// propositions. Le vote peut être changé jusqu'à la clôture : tous les joueurs
// connectés ont voté, le chrono (s'il est réglé) est fini, ou l'hôte la demande.

import { useState, useSyncExternalStore } from 'react';
import { RankKingEvents, type IRankKingRoundView } from '@rank-king/shared';
import ConfirmDialog from '../../../hub/ConfirmDialog';
import { connection, socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';
import Countdown from './Countdown';

interface Props {
  round: IRankKingRoundView;
  isKing: boolean;
  kingPseudo: string;
  voterCount: number;
  theme: string | null;
  isHost: boolean;
}

export default function ThemeVotePanel({
  round,
  isKing,
  kingPseudo,
  voterCount,
  theme,
  isHost,
}: Props) {
  const deadline = useGameStore((s) => s.deadline);
  // Aucun tic une fois la connexion coupée.
  const connected = useSyncExternalStore(connection.subscribe, connection.isReady);
  const [closing, setClosing] = useState(false);

  function closeVote() {
    setClosing(false);
    socket.emit(RankKingEvents.CLOSE_VOTE, { roundId: round.id });
  }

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
        {deadline && <Countdown deadline={deadline} sound={isHost && connected} />}
        {isKing ? (
          <p className="hint">
            Les joueurs cherchent votre thème{theme ? ` : « ${theme} »` : ''}.
          </p>
        ) : (
          <>
            <p className="hint">
              {round.myVote === null
                ? 'Choisissez le thème que le Roi avait en tête.'
                : 'Vote enregistré. Vous pouvez le changer tant que le vote est ouvert.'}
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
        {!deadline &&
          (isHost ? (
            <button
              type="button"
              className="btn"
              onClick={() =>
                round.hasVoted.length < voterCount ? setClosing(true) : closeVote()
              }
            >
              Clore le vote
            </button>
          ) : (
            <p className="hint">
              Le vote se termine quand tout le monde a voté, ou quand l'hôte le clôt.
            </p>
          ))}
        {closing && (
          <ConfirmDialog
            title="Clore le vote ?"
            message="Des joueurs n'ont pas voté : ils ne marqueront pas de point."
            confirmLabel="Oui, clore"
            onConfirm={closeVote}
            onCancel={() => setClosing(false)}
          />
        )}
      </section>
    </>
  );
}

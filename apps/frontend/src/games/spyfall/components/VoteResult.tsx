// Résultat du vote en phase BONUS_GUESS, donc quand l'imposteur est désigné :
// les innocents marquent chacun 1 point, puis il tente sa devinette. Les autres
// issues vont directement aux résultats de manche (voir RoundReveal).

import type { IPlayer } from '@spyfall/shared';
import type { VoteResult as VoteResultData } from '../store/gameStore';

interface Props {
  result: VoteResultData;
  players: IPlayer[];
}

export default function VoteResult({ result, players }: Props) {
  const accused = players.find((p) => p.id === result.accusedPlayerId);

  return (
    <section className="card vote-result">
      <h2 className="vote-title">Résultat du vote</h2>

      {accused ? (
        <p className="vote-result-accused">
          <span className="vote-avatar" aria-hidden="true">
            {accused.avatar || '🙂'}
          </span>
          <strong>{accused.pseudo}</strong> a été désigné.
        </p>
      ) : (
        <p className="vote-result-accused">
          Aucune majorité : personne n'a été désigné.
        </p>
      )}

      <p className="vote-result-outcome vote-result-win">
        ✅ C'était bien l'imposteur ! Chaque innocent marque 1 point.
      </p>
    </section>
  );
}

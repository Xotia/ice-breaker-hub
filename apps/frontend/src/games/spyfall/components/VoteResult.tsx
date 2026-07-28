// Résultat du vote (affiché à tous en phase BONUS_GUESS).
//
// Rappelle qui a été désigné et l'issue selon les règles :
// - accusé = imposteur → les innocents marquent chacun 1 point ;
// - accusé ≠ imposteur, ou aucune majorité (égalité / pas de vote) → l'imposteur
//   n'est pas démasqué et marque 1 point.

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

      {result.wasImposter ? (
        <p className="vote-result-outcome vote-result-win">
          ✅ C'était bien l'imposteur ! Chaque innocent marque 1 point.
        </p>
      ) : (
        <p className="vote-result-outcome vote-result-lose">
          ❌ L'imposteur n'a pas été démasqué et marque 1 point.
        </p>
      )}
    </section>
  );
}

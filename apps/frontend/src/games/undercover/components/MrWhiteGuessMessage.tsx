// Annonce à tous de la proposition de Mr. White : au fil de la manche puis dans
// ses résultats. Lue sur la manche, donc conservée après un rechargement.

import type { IUndercoverMrWhiteGuess } from '@undercover/shared';

interface Props {
  guess: IUndercoverMrWhiteGuess | null;
}

export default function MrWhiteGuessMessage({ guess }: Props) {
  if (!guess) return null;

  return (
    <p
      className={`mrwhite-guess-message ${guess.correct ? 'vote-result-win' : 'vote-result-lose'}`}
      role="status"
    >
      Mr. White a proposé « {guess.guessedWord} » :{' '}
      {guess.correct ? 'bonne réponse !' : 'mauvaise réponse.'}
    </p>
  );
}

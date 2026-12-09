// Phase MRWHITE_GUESS : Mr. White (éliminé) tente de deviner le mot civil pour
// une victoire immédiate des infiltrés. Tous les autres joueurs attendent.
//
// Gating "suis-je Mr. White" : `myRole.role === 'MRWHITE'` suffit — la phase
// MRWHITE_GUESS n'est atteinte que si l'éliminé du vote était Mr. White, et la
// config n'autorise au plus 1 Mr. White par manche (voir `undercover-game.logic.ts`
// `assignRoles`). Pas besoin de vérifier `myRole.eliminated` séparément.

import { useState } from 'react';
import { UndercoverEvents } from '@undercover/shared';
import { socket } from '../services/socket';
import { useGameStore } from '../store/gameStore';

interface Props {
  isMrWhite: boolean;
  roundId: string;
}

export default function MrWhiteGuessPanel({ isMrWhite, roundId }: Props) {
  const [guess, setGuess] = useState('');
  // Une seule devinette par manche : l'envoi se désactive dès la première.
  const [submitted, setSubmitted] = useState(false);
  const result = useGameStore((s) => s.mrWhiteGuessResult);

  function handleSubmit() {
    const trimmed = guess.trim();
    if (!trimmed || submitted) return;
    setSubmitted(true);
    socket.emit(UndercoverEvents.MRWHITE_GUESS, {
      roundId,
      guessedWord: trimmed,
    });
  }

  return (
    <section className="card mrwhite-guess-panel">
      <h2 className="vote-title">Devinette de Mr. White</h2>

      {result && (
        <p className={result.correct ? 'vote-result-win' : 'vote-result-lose'}>
          {result.correct
            ? `✅ « ${result.guessedWord} » — Mr. White a deviné le mot civil !`
            : `❌ « ${result.guessedWord} » — ce n'était pas le bon mot.`}
        </p>
      )}

      {isMrWhite ? (
        <div className="field-row">
          <input
            type="text"
            value={guess}
            placeholder="Votre devinette…"
            maxLength={100}
            disabled={submitted}
            onChange={(e) => setGuess(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          />
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={submitted}
          >
            Deviner
          </button>
        </div>
      ) : (
        <p className="hint">
          Mr. White essaie de deviner le mot des civils…
        </p>
      )}
    </section>
  );
}

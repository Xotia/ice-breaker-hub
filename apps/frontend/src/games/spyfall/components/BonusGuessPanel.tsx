// Tentative bonus de l'imposteur : deviner le lieu mystère (phase BONUS_GUESS,
// ouverte seulement si le vote l'a désigné).
//
// - Seul l'imposteur voit la grille des lieux ; les autres joueurs voient un écran
//   d'attente (il est déjà démasqué : sa devinette ne le trahit pas).
// - Un lieu correctement deviné rapporte +1 point bonus à l'imposteur (règle serveur).
// - Après soumission, on désactive la grille en attendant la fin de manche.

import { useState } from 'react';
import { SpyfallEvents } from '@spyfall/shared';
import { socket } from '../services/socket';

interface Props {
  isImposter: boolean;
  roundId: string;
  /** Lieux possibles (chargés depuis le backend) ; vide tant que non chargés. */
  locations: string[];
}

export default function BonusGuessPanel({ isImposter, roundId, locations }: Props) {
  const [guessed, setGuessed] = useState<string | null>(null);

  if (!isImposter) {
    return (
      <section className="card">
        <h2 className="vote-title">Tentative de l'imposteur</h2>
        <p className="hint">L'imposteur tente de deviner le lieu mystère…</p>
      </section>
    );
  }

  function handleGuess(location: string) {
    if (guessed) return; // une seule tentative
    setGuessed(location);
    socket.emit(SpyfallEvents.BONUS_GUESS, { roundId, guessedLocation: location });
  }

  return (
    <section className="card bonus-panel">
      <h2 className="vote-title">Devinez le lieu mystère</h2>
      <p className="hint">
        {guessed
          ? 'Choix envoyé, révélation de la manche en cours…'
          : 'Trouvez le bon lieu pour marquer 1 point bonus.'}
      </p>

      {locations.length === 0 ? (
        <p className="hint">Chargement des lieux…</p>
      ) : (
        <div className="bonus-grid">
          {locations.map((location) => (
            <button
              key={location}
              type="button"
              className={`bonus-option${guessed === location ? ' bonus-option-selected' : ''}`}
              disabled={guessed !== null}
              onClick={() => handleGuess(location)}
            >
              {location}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

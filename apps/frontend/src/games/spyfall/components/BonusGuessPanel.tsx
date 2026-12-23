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
import LocationsPending from './LocationsPending';

interface Props {
  isImposter: boolean;
  roundId: string;
  /** Lieux possibles (chargés depuis le backend) ; vide tant que non chargés. */
  locations: string[];
  failed: boolean;
  onRetry: () => void;
  /** Lieux barrés par ce joueur : signalés, toujours sélectionnables. */
  crossed: string[];
}

export default function BonusGuessPanel({
  isImposter,
  roundId,
  locations,
  failed,
  onRetry,
  crossed,
}: Props) {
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
        <LocationsPending failed={failed} onRetry={onRetry} />
      ) : (
        <div className="bonus-grid">
          {locations.map((location) => (
            <button
              key={location}
              type="button"
              className={[
                'bonus-option',
                crossed.includes(location) && 'bonus-option-crossed',
                guessed === location && 'bonus-option-selected',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={crossed.includes(location) ? `${location}, barré` : undefined}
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

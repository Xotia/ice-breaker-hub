// Bannière d'erreur globale : affiche le dernier message `error` reçu du serveur.
//
// Le message est posé dans le store par `useSocketEvents` (listener ERROR) et
// s'efface automatiquement après quelques secondes, ou au clic sur « Fermer ».
// Montée une fois au niveau de l'app, elle couvre toutes les pages.

import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';

const AUTO_DISMISS_MS = 5000;

export default function ErrorBanner() {
  const errorMessage = useGameStore((s) => s.errorMessage);
  const setError = useGameStore((s) => s.setError);

  useEffect(() => {
    if (!errorMessage) return;
    const timer = setTimeout(() => setError(null), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [errorMessage, setError]);

  if (!errorMessage) return null;

  return (
    <div className="error-banner" role="alert">
      <span>{errorMessage}</span>
      <button
        type="button"
        className="error-banner-close"
        aria-label="Fermer le message d'erreur"
        onClick={() => setError(null)}
      >
        ✕
      </button>
    </div>
  );
}

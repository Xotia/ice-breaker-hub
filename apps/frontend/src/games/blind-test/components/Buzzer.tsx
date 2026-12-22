// Gros buzzer. Réactif au premier contact (`pointerdown`) ; `click` couvre le
// clavier (Entrée, Espace) et ne renvoie rien si le contact vient d'être
// envoyé. Un seul envoi par ouverture : le verrou retombe quand la phase ou
// l'extrait change. Le sens ne repose pas sur la couleur : chaque état a son
// texte, son trait de bordure et son motif.

import { useEffect, useRef } from 'react';
import type { BuzzerView } from '../lib/buzzerView';

interface Props {
  view: BuzzerView;
  /** Clé de l'ouverture en cours : change à chaque extrait ou changement de phase. */
  resetKey: string;
  onBuzz: () => void;
}

export default function Buzzer({ view, resetKey, onBuzz }: Props) {
  const sent = useRef(false);

  useEffect(() => {
    sent.current = false;
  }, [resetKey]);

  function fire() {
    if (view.kind !== 'open' || sent.current) return;
    sent.current = true;
    // Vibration facultative : ignorée si le navigateur ne la gère pas.
    navigator.vibrate?.(40);
    onBuzz();
  }

  const open = view.kind === 'open';
  return (
    <div className="bt-buzzer-wrap">
      <button
        type="button"
        data-testid="buzzer"
        className={`bt-buzzer bt-buzzer-${view.kind}`}
        disabled={!open}
        onPointerDown={fire}
        onClick={fire}
      >
        <span className="bt-buzzer-label">{view.label}</span>
      </button>
      <p className="bt-buzzer-hint" role="status" data-testid="buzzer-hint">
        {view.hint}
      </p>
    </div>
  );
}

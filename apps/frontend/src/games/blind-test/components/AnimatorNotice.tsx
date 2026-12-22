import { useEffect, useRef } from 'react';

const AUTO_DISMISS_MS = 10_000;

interface Props {
  visible: boolean;
  onDismiss: () => void;
}

/** Avertit le joueur qu'il vient de devenir l'animateur (il sort alors du classement). */
export default function AnimatorNotice({ visible, onDismiss }: Props) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => dismissRef.current(), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;
  return (
    <div className="host-notice" role="status">
      <span>
        Vous êtes maintenant l'animateur de la partie. Vous ne buzzez plus et
        vous n'êtes plus dans le classement.
      </span>
      <button type="button" className="btn btn-small" onClick={onDismiss}>
        OK
      </button>
    </div>
  );
}

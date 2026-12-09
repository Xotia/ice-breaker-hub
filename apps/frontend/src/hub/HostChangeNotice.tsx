import { useEffect, useRef } from "react";

const AUTO_DISMISS_MS = 10_000;

interface HostChangeNoticeProps {
  visible: boolean;
  onDismiss: () => void;
}

/** Avertit le joueur qu'il vient de devenir l'hôte (l'ancien hôte est parti ou resté coupé). */
export default function HostChangeNotice({
  visible,
  onDismiss,
}: HostChangeNoticeProps) {
  // Le minuteur ne dépend que de `visible` : un `onDismiss` recréé à chaque
  // rendu du parent ne doit pas le relancer.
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
      <span>Vous êtes maintenant l'hôte de la partie.</span>
      <button type="button" className="btn btn-small" onClick={onDismiss}>
        OK
      </button>
    </div>
  );
}

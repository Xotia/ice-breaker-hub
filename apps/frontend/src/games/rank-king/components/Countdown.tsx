// Compte à rebours du vote. Le serveur fait autorité : le décompte est dérivé
// de `endsAt` (ISO) et recalculé à chaque tick, donc juste après un rechargement.

import { useEffect, useState } from 'react';

interface Props {
  endsAt: string | null;
}

function remainingSeconds(endsAt: string | null): number | null {
  if (!endsAt) return null;
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000));
}

export default function Countdown({ endsAt }: Props) {
  const [remaining, setRemaining] = useState(() => remainingSeconds(endsAt));

  // `endsAt` ne change pas pendant un vote : l'état initial suffit, le parent
  // remonte le composant (`key`) pour un nouveau vote.
  useEffect(() => {
    if (!endsAt) return;
    const interval = setInterval(() => setRemaining(remainingSeconds(endsAt)), 500);
    return () => clearInterval(interval);
  }, [endsAt]);

  if (remaining === null) return null;
  return (
    <div
      className={`rk-countdown${remaining <= 10 ? ' rk-countdown-urgent' : ''}`}
      role="timer"
      aria-live="off"
    >
      {remaining} s
    </div>
  );
}

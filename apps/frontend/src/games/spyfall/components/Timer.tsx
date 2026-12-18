// Compte à rebours de la phase de discussion.
//
// Le serveur fait autorité : le décompte est DÉRIVÉ de `phaseEndsAt` (timestamp
// ISO) et non compté côté client. Recalculé à chaque tick à partir de l'horloge
// locale, il reste cohérent après un rechargement de page ou un décalage de tick.

import { useEffect, useState } from 'react';

interface Props {
  /** Fin de phase (ISO string, autorité serveur) ou null si pas de compte à rebours. */
  phaseEndsAt: string | null;
}

/** Secondes restantes jusqu'à `phaseEndsAt` (≥ 0), ou null si pas d'échéance. */
function remainingSeconds(phaseEndsAt: string | null): number | null {
  if (!phaseEndsAt) return null;
  const diffMs = new Date(phaseEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 1000));
}

function format(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function Timer({ phaseEndsAt }: Props) {
  // `tick` ne sert qu'à relancer le rendu chaque seconde : le décompte lui-même
  // est recalculé depuis l'horloge à chaque rendu (voir remainingSeconds).
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!phaseEndsAt) return;
    const interval = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, [phaseEndsAt]);

  const remaining = remainingSeconds(phaseEndsAt);

  const isUrgent = remaining !== null && remaining <= 30;

  return (
    <div className={`timer${isUrgent ? ' timer-urgent' : ''}`} role="timer" aria-live="off">
      {remaining === null ? '--:--' : format(remaining)}
    </div>
  );
}

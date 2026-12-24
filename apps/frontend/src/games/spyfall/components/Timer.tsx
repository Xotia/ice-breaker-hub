// Compte à rebours de la phase de discussion, compté depuis la réception du
// temps restant envoyé par le serveur (voir lib/deadline.ts).

import type { Deadline } from '../../../lib/deadline';
import { useCountdown } from '../../../lib/useCountdown';

interface Props {
  deadline: Deadline;
  /** Tics sonores : le téléphone de l'hôte seulement. */
  sound: boolean;
}

function format(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function Timer({ deadline, sound }: Props) {
  const remaining = useCountdown(deadline, sound);
  const isUrgent = remaining <= 30;

  return (
    <div className={`timer${isUrgent ? ' timer-urgent' : ''}`} role="timer" aria-live="off">
      {format(remaining)}
    </div>
  );
}

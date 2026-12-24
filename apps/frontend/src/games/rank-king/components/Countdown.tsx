// Compte à rebours du vote, compté depuis la réception du temps restant envoyé
// par le serveur (voir lib/deadline.ts).

import type { Deadline } from '../../../lib/deadline';
import { useCountdown } from '../../../lib/useCountdown';

interface Props {
  deadline: Deadline;
  /** Tics sonores : le téléphone de l'hôte seulement. */
  sound: boolean;
}

export default function Countdown({ deadline, sound }: Props) {
  const remaining = useCountdown(deadline, sound);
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

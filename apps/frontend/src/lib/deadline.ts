// Échéance d'un chrono serveur. Le serveur envoie le temps restant et le client
// compte à partir de la réception : l'heure du téléphone, peut-être fausse,
// n'entre jamais dans le calcul, seules des durées sont mesurées. Partagé avec
// When I Dream (apps/when-i-dream/web).

export interface Deadline {
  ms: number;
  wall: number;
  mono: number;
}

export function deadlineIn(ms: number): Deadline {
  return { ms, wall: Date.now(), mono: performance.now() };
}

/**
 * Temps restant, négatif une fois l'échéance passée. Deux mesures, la plus
 * avancée gagne : l'horloge monotone peut s'arrêter pendant la veille d'un
 * téléphone, l'horloge murale peut être reculée en cours de route.
 */
export function msLeft(deadline: Deadline): number {
  const elapsed = Math.max(Date.now() - deadline.wall, performance.now() - deadline.mono);
  return deadline.ms - elapsed;
}

export function secondsLeft(deadline: Deadline): number {
  return Math.max(0, Math.ceil(msLeft(deadline) / 1000));
}

/** Passé ce retard, le son de fin n'a plus de sens (téléphone resté endormi). */
export const DING_MAX_LATE_MS = 3000;

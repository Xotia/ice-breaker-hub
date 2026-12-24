// Chrono affiché des jeux en réseau, avec ses sons (voir lib/chrono.ts).

import { useEffect, useState } from "react";
import { playTick, unlockAudio } from "./chrono";
import { secondsLeft, type Deadline } from "./deadline";

/**
 * Secondes restantes, avec `sound` un tic par changement de seconde : après un
 * réveil, un seul tic et non une rafale de rattrapage.
 */
export function useCountdown(deadline: Deadline, sound: boolean): number {
  const [, setNow] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [deadline]);
  const remaining = secondsLeft(deadline);
  useEffect(() => {
    if (sound && remaining > 0) playTick(remaining <= 10);
  }, [remaining, sound]);
  return remaining;
}

/** iOS n'autorise le son qu'après un geste : chaque appui le débloque. */
export function useUnlockAudio(): void {
  useEffect(() => {
    document.addEventListener("click", unlockAudio, true);
    return () => document.removeEventListener("click", unlockAudio, true);
  }, []);
}

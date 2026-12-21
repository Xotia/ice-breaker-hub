// Minuteur commun à Time's Up et Qui suis-je ? : le temps restant est déduit de
// l'heure d'échéance, donc juste même après un téléphone verrouillé ou un
// onglet ralenti.

import { useEffect, useState } from "react";

function secondsLeft(deadline: number): number {
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

/**
 * Secondes restantes avant `deadline` (époque en ms), rafraîchies 4 fois par
 * seconde. Une nouvelle échéance demande un nouveau montage (`key`).
 */
export function useSecondsLeft(deadline: number): number {
  const [left, setLeft] = useState(() => secondsLeft(deadline));
  useEffect(() => {
    const id = setInterval(() => setLeft(secondsLeft(deadline)), 250);
    return () => clearInterval(id);
  }, [deadline]);
  return left;
}

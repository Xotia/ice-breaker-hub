// Barème de points de "Tout Pile".
//
// Valeurs provisoires, barème définitif à venir (l'utilisateur le fournira plus tard) —
// isolées ici pour être faciles à retrouver et éditer sans toucher au store ni aux pages.

import type { Question } from "../data/questions";

export const POINTS_ANSWERER_PILE = 3; // l'équipe qui répond tombe dans la tolérance
export const POINTS_GUESSER_CORRECT = 2; // l'équipe qui devine +/-/= a raison
export const POINTS_GUESSER_WRONG = 0;

export type Call = "+" | "-" | "=";

export interface RoundEvaluation {
  answererPile: boolean;
  callCorrect: boolean;
  pointsAnswerer: number;
  pointsGuesser: number;
}

/**
 * Évalue une manche : compare la vraie réponse à la fois à la réponse chiffrée donnée
 * par l'équipe qui répond et à l'appel +/-/= de l'équipe qui devine.
 * Les deux équipes peuvent marquer des points le même tour (bonus indépendants).
 */
export function evaluateRound(
  trueValue: number,
  guess: number,
  guesserCall: Call,
  tolerance: number,
): RoundEvaluation {
  const diff = trueValue - guess;
  const category: Call = Math.abs(diff) <= tolerance ? "=" : diff > 0 ? "+" : "-";
  const answererPile = category === "=";
  const callCorrect = guesserCall === category;

  return {
    answererPile,
    callCorrect,
    pointsAnswerer: answererPile ? POINTS_ANSWERER_PILE : 0,
    pointsGuesser: callCorrect ? POINTS_GUESSER_CORRECT : POINTS_GUESSER_WRONG,
  };
}

/** Tolérance effective d'une question : celle de la question si définie, sinon le défaut de partie. */
export function effectiveTolerance(question: Question, defaultTolerance: number): number {
  return question.tolerance ?? defaultTolerance;
}

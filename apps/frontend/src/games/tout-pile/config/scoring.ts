// Barème de points de "Tout Pile".
//
// Valeurs provisoires, barème définitif à venir (l'utilisateur le fournira plus tard) —
// isolées ici pour être faciles à retrouver et éditer sans toucher au store ni aux pages.

import type { Question } from "../data/questions";

export const POINTS_ANSWERER_PILE = 3; // l'équipe qui répond tombe dans la tolérance
export const POINTS_GUESSER_CORRECT = 2; // l'équipe qui devine +/-/= a raison
export const POINTS_GUESSER_WRONG = 0;

/**
 * Marge d'une question « approchée », en pourcentage de la vraie réponse. Une
 * question « exacte » n'en a aucune. La marge est affichée avec la question :
 * les deux équipes savent ce que vaut « pile ».
 */
export const APPROX_PERCENT = 5;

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

/** Marge absolue d'une question : 0 si exacte, sinon `APPROX_PERCENT` % de la réponse. */
export function toleranceFor(question: Pick<Question, "answer" | "exact">): number {
  return question.exact ? 0 : (Math.abs(question.answer) * APPROX_PERCENT) / 100;
}

/** Libellé de la marge, affiché sous la question. */
export function precisionLabel(question: Pick<Question, "exact">): string {
  return question.exact ? "Réponse exacte" : `À ${APPROX_PERCENT} % près`;
}

/**
 * Bornes du « pile », arrondies vers l'intérieur pour l'affichage à la
 * révélation : à l'unité, ou au centième si la réponse a des décimales.
 */
export function pileRange(question: Pick<Question, "answer" | "exact">): [number, number] {
  const tolerance = toleranceFor(question);
  const scale = Number.isInteger(question.answer) ? 1 : 100;
  return [
    Math.ceil((question.answer - tolerance) * scale) / scale,
    Math.floor((question.answer + tolerance) * scale) / scale,
  ];
}

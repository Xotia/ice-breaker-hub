// Banque de questions de "Tout Pile", éditée à la main dans questions.json
// (import ES statique, supporté nativement par Vite/TS via `resolveJsonModule`).

import rawQuestions from "./questions.json";

/** Type de question pour la génération automatique du texte via `type` + `sujet`. */
export type QuestionType = "Taille" | "Poids" | "Montant" | "Année" | "Distance" | "Temps";

const TYPE_LEADIN: Record<QuestionType, string> = {
  Taille: "Quelle est la taille",
  Poids: "Quel est le poids",
  Montant: "Quel est",
  Année: "Quelle est l'année",
  Distance: "Quelle est la distance",
  Temps: "Quel est le temps",
};

/**
 * Construit le texte d'une question à partir d'un `type` et d'un `sujet`.
 * Concaténation brute (`leadin + " " + sujet + " ?"`), aucune logique d'accord/élision : le
 * `sujet` doit déjà contenir l'article/préposition/élision correcte (voir README).
 */
export function buildQuestionText(type: QuestionType, sujet: string): string {
  return `${TYPE_LEADIN[type]} ${sujet} ?`;
}

/** Entrée brute telle qu'écrite dans questions.json : soit `text`, soit `type` + `sujet`. */
interface RawQuestion {
  id: string;
  text?: string;
  type?: QuestionType;
  sujet?: string;
  answer: number;
  tolerance?: number;
  category?: string;
  source?: string;
}

export interface Question {
  id: string;
  text: string;
  /** Présents seulement si la question a été générée via le système type+sujet (sinon absents). */
  type?: QuestionType;
  sujet?: string;
  answer: number;
  /** Marge de tolérance pour considérer une réponse comme "pile". Si absent, `defaultTolerance` du store s'applique. */
  tolerance?: number;
  category?: string;
  /** URL (généralement Wikipédia) affichée en lien "🔗 Source" lors de la révélation de la réponse. */
  source?: string;
}

function resolveQuestion(raw: RawQuestion): Question {
  const text =
    raw.text ??
    (raw.type && raw.sujet
      ? buildQuestionText(raw.type, raw.sujet)
      : (() => {
          throw new Error(`Question ${raw.id}: il faut "text" ou ("type" + "sujet")`);
        })());

  return {
    id: raw.id,
    text,
    type: raw.type,
    sujet: raw.sujet,
    answer: raw.answer,
    tolerance: raw.tolerance,
    category: raw.category,
    source: raw.source,
  };
}

export const questions: Question[] = (rawQuestions as RawQuestion[]).map(resolveQuestion);

// Signalement de questions "Tout Pile" : persisté en localStorage (pas de backend pour ce jeu),
// affiché dans un dashboard interne (FlagsPage). Clé préfixée pour éviter toute collision future
// (seul autre usage de localStorage dans le projet : AuthContext, clés plates non préfixées).

const FLAGS_KEY = "tout-pile:flags";

export interface QuestionFlag {
  questionId: string;
  questionText: string;
  answer: number;
  timestamp: number;
  note?: string;
}

export function getFlags(): QuestionFlag[] {
  try {
    const raw = localStorage.getItem(FLAGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuestionFlag[]) : [];
  } catch {
    return [];
  }
}

export function addFlag(flag: Omit<QuestionFlag, "timestamp">): void {
  const flags = getFlags();
  flags.push({ ...flag, timestamp: Date.now() });
  localStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
}

export function removeFlag(index: number): void {
  const flags = getFlags();
  flags.splice(index, 1);
  localStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
}

export function clearFlags(): void {
  localStorage.removeItem(FLAGS_KEY);
}

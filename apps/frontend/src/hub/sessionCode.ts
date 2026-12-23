// Code de partie saisi à la main ou collé. Le champ garde la valeur telle que
// tapée : la réécrire pendant la frappe casse la composition des claviers
// Android. On ne normalise qu'à l'envoi.

export function normalizeCode(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

/** Attributs des champs de code (la classe l'affiche en majuscules). */
export const codeInputProps = {
  className: 'code-input',
  autoCapitalize: 'characters',
  autoCorrect: 'off',
  autoComplete: 'off',
  spellCheck: false,
} as const;

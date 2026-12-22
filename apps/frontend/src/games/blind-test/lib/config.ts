// Règles de config miroirs du serveur (`blind-test.constants.ts`). Séparé des
// composants pour Fast Refresh.

/** L'animateur et au moins 2 joueurs. */
export const MIN_PEOPLE = 3;
/** Animateur compris. */
export const MAX_PEOPLE = 10;

export function canStart(peopleCount: number): boolean {
  return peopleCount >= MIN_PEOPLE && peopleCount <= MAX_PEOPLE;
}

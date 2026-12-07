// Règle pure côté client : détermine le describer courant.
//
// Mirroir exact de `getCurrentDescriber` (backend, `undercover-game.logic.ts`) :
// le premier joueur de `turnOrder` qui n'est ni éliminé, ni déjà passé ce
// tour. `null` si tout le monde a décrit (le tour bascule alors en VOTE côté
// serveur — `PHASE_CHANGED` suit).
//
// Dupliquée plutôt qu'importée : aucune dépendance runtime du frontend vers
// le code backend, seuls les types/events `@undercover/shared` sont partagés.
export function getCurrentDescriber(
  turnOrder: readonly string[],
  eliminatedPlayerIds: ReadonlySet<string>,
  describedThisTurn: ReadonlySet<string>,
): string | null {
  for (const playerId of turnOrder) {
    if (
      !eliminatedPlayerIds.has(playerId) &&
      !describedThisTurn.has(playerId)
    ) {
      return playerId;
    }
  }
  return null;
}

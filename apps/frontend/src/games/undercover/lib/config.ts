// Validation de config de partie — mirroir de la règle serveur
// (`isRoundConfigValid`) : au moins 3 joueurs, 1 infiltré (Undercover ou
// Mr. White) et 2 civils, sinon la manche serait gagnée dès la distribution.
//
// Séparée de `ConfigForm.tsx` (qui ne doit exporter que le composant) pour
// respecter la règle React Fast Refresh (`react-refresh/only-export-components`).
import type { UndercoverConfig } from '../store/gameStore';

export const MIN_PLAYERS = 3;

export function isConfigValid(
  config: UndercoverConfig,
  playerCount: number,
): boolean {
  if (playerCount < MIN_PLAYERS) return false;
  const infiltratorCount =
    config.undercoverCount + (config.mrWhiteEnabled ? 1 : 0);
  return infiltratorCount >= 1 && playerCount - infiltratorCount >= 2;
}

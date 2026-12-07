// Validation de config de partie — mirroir de la règle serveur
// (`UndercoverGameService.startRound`) : au moins 3 joueurs, et
// `undercoverCount + (mrWhiteEnabled?1:0) < playerCount` (au moins 1 civil).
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
  return infiltratorCount < playerCount;
}

import { HttpException } from '@nestjs/common';
import { journal } from '../../common/journal';
import type { GameId } from '../session/session-game';

export type GameLogEvent = 'connexion' | 'coupure' | 'départ' | 'manche';

/**
 * Une ligne de journal par mouvement d'un joueur. Jamais de pseudo, de rôle, de
 * mot, de lieu ni de clé d'accès : seulement le jeu, le code et le début de
 * l'identifiant du joueur (pour une manche, celui qui l'a lancée).
 */
export function logGameEvent(
  game: GameId,
  sessionId: string,
  event: GameLogEvent,
  playerId: string,
): void {
  journal({ level: 'info', game, code: sessionId, event, playerId });
}

/**
 * Erreur avalée par un gestionnaire de jeu. Un refus normal est une
 * `HttpException` 4xx au texte écrit par l'appli : une ligne sans pile. Tout le
 * reste est inattendu : type, message nettoyé et pile.
 */
export function logGameError(
  game: GameId,
  sessionId: string | undefined,
  event: string,
  playerId: string | undefined,
  error: unknown,
): void {
  const entry = { game, code: sessionId, event, playerId };
  if (error instanceof HttpException && error.getStatus() < 500) {
    journal({ ...entry, level: 'refus', detail: error.message });
  } else {
    journal({ ...entry, level: 'erreur', error });
  }
}

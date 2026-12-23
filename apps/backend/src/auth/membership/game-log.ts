import { Logger } from '@nestjs/common';
import type { GameId } from '../session/session-game';

export type GameLogEvent = 'connexion' | 'coupure' | 'départ' | 'manche';

const logger = new Logger('Partie');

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
  logger.log(`${game} ${sessionId} ${event} ${playerId.slice(0, 8)}`);
}

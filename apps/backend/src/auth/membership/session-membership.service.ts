import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Player } from '../entities/player.entity';
import { PlayerService } from '../player/player.service';
import { SessionService } from '../session/session.service';
import { SessionSerializer } from './session-serializer';

/** Délai pendant lequel un hôte coupé garde son rôle (surchargeable par `HOST_GRACE_MS`). */
export const DEFAULT_HOST_GRACE_MS = 60_000;

/**
 * Seuil par défaut : en dessous, la partie se termine d'elle-même. Chaque jeu
 * passe son propre seuil à `leave` (Undercover et Spyfall : 3).
 */
export const DEFAULT_MIN_PLAYERS_TO_CONTINUE = 3;

/** Appelé quand le délai de grâce de l'hôte expire et que la main passe à un autre joueur. */
export type HostHandoverListener = (
  sessionId: string,
  newHostPlayerId: string,
) => void | Promise<void>;

export interface LeaveOutcome {
  player: Player;
  /** Vrai si le partant était l'hôte (le successeur peut être `null` si personne n'est connecté). */
  hostChanged: boolean;
  hostPlayerId: string | null;
  /** Joueurs restants (non partis), partant exclu. */
  remaining: number;
  /** Vrai si `remaining` est passé sous le seuil du jeu : la partie doit se terminer. */
  belowMinimum: boolean;
}

/**
 * Appartenance des joueurs à une session, commune à tous les jeux en réseau :
 * départ définitif, fin de partie, passation de l'hôte. Elle ne connaît ni les
 * jeux ni les namespaces Socket.IO : chaque gateway émet ses propres événements
 * à partir des résultats et du rappel de passation différée.
 *
 * Les minuteurs de l'hôte coupé sont en mémoire (une partie jetable n'a pas à
 * survivre à un redémarrage : voir décision 0001).
 */
@Injectable()
export class SessionMembershipService implements OnModuleDestroy {
  private readonly logger = new Logger(SessionMembershipService.name);

  /** sessionId → minuteur de l'hôte coupé. */
  private readonly hostTimers = new Map<
    string,
    { playerId: string; timer: ReturnType<typeof setTimeout> }
  >();

  constructor(
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
    private readonly serializer: SessionSerializer,
  ) {}

  onModuleDestroy(): void {
    for (const { timer } of this.hostTimers.values()) {
      clearTimeout(timer);
    }
    this.hostTimers.clear();
  }

  /** Vrai si `remaining` joueurs ne suffisent plus à continuer. */
  static isBelowMinimum(
    remaining: number,
    minPlayers = DEFAULT_MIN_PLAYERS_TO_CONTINUE,
  ): boolean {
    return remaining < minPlayers;
  }

  /**
   * Premier joueur connecté et non parti dans l'ordre d'arrivée, `excludePlayerId`
   * écarté. `null` si personne ne convient.
   */
  async pickSuccessor(
    sessionId: string,
    excludePlayerId?: string,
  ): Promise<Player | null> {
    const players = await this.playerService.findBySessionId(sessionId);
    return players.find((p) => p.socketId && p.id !== excludePlayerId) ?? null;
  }

  /**
   * Retire définitivement un joueur de la partie. Si c'était l'hôte, la main
   * passe aussitôt au successeur. `null` si le joueur est inconnu ou déjà parti.
   */
  async leave(
    playerId: string,
    minPlayers = DEFAULT_MIN_PLAYERS_TO_CONTINUE,
  ): Promise<LeaveOutcome | null> {
    const player = await this.playerService.findById(playerId);
    if (!player || player.leftAt) {
      return null;
    }
    const sessionId = player.sessionId;
    await this.playerService.markLeft(playerId);

    const session = await this.sessionService.findOne(sessionId);
    let hostPlayerId = session?.hostPlayerId ?? null;
    const hostChanged = hostPlayerId === playerId;
    if (hostChanged) {
      this.cancelHostTimer(sessionId);
      hostPlayerId = (await this.pickSuccessor(sessionId))?.id ?? null;
      await this.sessionService.setHost(sessionId, hostPlayerId);
    }

    const remaining = (await this.playerService.findBySessionId(sessionId))
      .length;
    return {
      player,
      hostChanged,
      hostPlayerId,
      remaining,
      belowMinimum: SessionMembershipService.isBelowMinimum(
        remaining,
        minPlayers,
      ),
    };
  }

  /** Termine la partie. `false` si elle l'était déjà. */
  async end(sessionId: string): Promise<boolean> {
    const session = await this.sessionService.findOne(sessionId);
    if (!session || session.endedAt) {
      return false;
    }
    await this.sessionService.markEnded(sessionId);
    this.cancelHostTimer(sessionId);
    return true;
  }

  /**
   * Signale la coupure d'un joueur. Si c'est l'hôte, il garde son rôle pendant
   * `HOST_GRACE_MS` ; passé ce délai sans retour, la main passe au successeur
   * et `onHandover` en prévient la gateway.
   */
  async markDisconnected(
    playerId: string,
    sessionId: string,
    onHandover: HostHandoverListener,
  ): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    if (!session || session.endedAt || session.hostPlayerId !== playerId) {
      return;
    }
    this.cancelHostTimer(sessionId);
    const timer = setTimeout(() => {
      this.hostTimers.delete(sessionId);
      // Dans la file de la session : la passation relit l'état que les autres
      // gestionnaires (départ, retour) ne sont pas en train de modifier.
      this.serializer
        .run(sessionId, () =>
          this.handOverAfterGrace(sessionId, playerId, onHandover),
        )
        .catch((error: unknown) =>
          this.logger.error(
            `Passation de l'hôte impossible (session ${sessionId})`,
            error instanceof Error ? error.stack : String(error),
          ),
        );
    }, this.hostGraceMs());
    // Un minuteur en attente ne doit pas empêcher l'arrêt du processus.
    timer.unref?.();
    this.hostTimers.set(sessionId, { playerId, timer });
  }

  /**
   * Signale le retour d'un joueur : annule le minuteur s'il était l'hôte coupé.
   * Renvoie l'id du nouvel hôte si la main change à cette occasion, sinon `null` :
   * - la session n'a plus d'hôte : le joueur qui revient le devient ;
   * - l'hôte est absent sans minuteur en cours (le délai a expiré faute de
   *   successeur connecté) : la main passe au premier connecté dans l'ordre
   *   d'arrivée, c'est-à-dire en pratique au joueur qui revient.
   */
  async markReconnected(
    playerId: string,
    sessionId: string,
  ): Promise<string | null> {
    if (this.hostTimers.get(sessionId)?.playerId === playerId) {
      this.cancelHostTimer(sessionId);
    }
    const session = await this.sessionService.findOne(sessionId);
    if (!session || session.endedAt) {
      return null;
    }
    const hostId = session.hostPlayerId;
    if (!hostId) {
      await this.sessionService.setHost(sessionId, playerId);
      return playerId;
    }
    if (hostId === playerId || this.hostTimers.has(sessionId)) {
      return null;
    }
    const host = await this.playerService.findById(hostId);
    if (host && !host.leftAt && host.socketId) {
      return null;
    }
    const successor = await this.pickSuccessor(sessionId, hostId);
    if (!successor) {
      return null;
    }
    await this.sessionService.setHost(sessionId, successor.id);
    return successor.id;
  }

  private async handOverAfterGrace(
    sessionId: string,
    playerId: string,
    onHandover: HostHandoverListener,
  ): Promise<void> {
    const [session, former] = await Promise.all([
      this.sessionService.findOne(sessionId),
      this.playerService.findById(playerId),
    ]);
    const stillAbsent = former !== null && !former.leftAt && !former.socketId;
    if (!session || session.endedAt || session.hostPlayerId !== playerId) {
      return;
    }
    if (!stillAbsent) {
      return;
    }
    const successor = await this.pickSuccessor(sessionId, playerId);
    if (!successor) {
      return; // personne d'autre de connecté : il reste hôte à son retour
    }
    await this.sessionService.setHost(sessionId, successor.id);
    await onHandover(sessionId, successor.id);
  }

  private cancelHostTimer(sessionId: string): void {
    const entry = this.hostTimers.get(sessionId);
    if (entry) {
      clearTimeout(entry.timer);
      this.hostTimers.delete(sessionId);
    }
  }

  private hostGraceMs(): number {
    const configured = Number(process.env.HOST_GRACE_MS);
    return Number.isFinite(configured) &&
      configured >= 0 &&
      process.env.HOST_GRACE_MS
      ? configured
      : DEFAULT_HOST_GRACE_MS;
  }
}

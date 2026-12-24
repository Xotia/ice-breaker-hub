import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import {
  BlindTestEvents,
  IBlindTestGameEnded,
  IPlayer,
} from '@blind-test/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { refuseOtherGame } from '../../../auth/session/session-game';
import { logGameError, logGameEvent } from '../../../auth/membership/game-log';
import { SessionMembershipService } from '../../../auth/membership/session-membership.service';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { Player } from '../../../auth/entities/player.entity';
import { getAllowedOrigins } from '../../../common/cors';
import { BlindTestGameService } from './blind-test-game.service';
import { MIN_PEOPLE } from './blind-test.constants';

/** Contexte associé à un socket connecté (résolu au `join-session`). */
interface SocketContext {
  playerId: string;
  sessionId: string;
}

interface ExtractPayload {
  extractNumber?: unknown;
}

/**
 * Gateway WebSocket de Blind Test (namespace `/blind-test`).
 *
 * Le serveur fait autorité. L'animateur (le créateur, distinct de l'hôte)
 * ouvre les buzzers ; le premier buzz reçu prend la main, les autres sont
 * ignorés. Toute action passe par la file de la session
 * (`SessionSerializer`) : elles s'exécutent une à une, dans l'ordre où le
 * serveur les reçoit, donc deux buzz presque simultanés n'ont qu'un gagnant.
 * Aucune donnée secrète : l'état complet part à tous à chaque changement.
 */
@WebSocketGateway({
  namespace: 'blind-test',
  cors: { origin: getAllowedOrigins() },
})
export class BlindTestGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  private server: Server;

  /** socketId → { playerId, sessionId }, alimenté au join, nettoyé au disconnect. */
  private readonly contexts = new Map<string, SocketContext>();

  constructor(
    private readonly gameService: BlindTestGameService,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
    private readonly membership: SessionMembershipService,
    private readonly serializer: SessionSerializer,
  ) {}

  // -------------------------------------------------------------------------
  // Événements communs à tous les jeux
  // -------------------------------------------------------------------------

  @SubscribeMessage(BlindTestEvents.JOIN_SESSION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    if (!data?.sessionId || !data.playerId) {
      client.emit(BlindTestEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    // Posé tout de suite : une coupure qui suit rejoint la file de cette session.
    (client.data as { sessionId?: string }).sessionId = data.sessionId;
    await this.serializer.run(data.sessionId, () =>
      this.guarded(client, BlindTestEvents.JOIN_SESSION, data.sessionId, () =>
        this.doJoin(client, data),
      ),
    );
  }

  private async doJoin(
    client: Socket,
    data: { playerId: string; sessionId: string },
  ): Promise<void> {
    if (client.disconnected) {
      return;
    }
    const session = await this.sessionService.findOne(data.sessionId);
    if (!session) {
      client.emit(BlindTestEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    if (refuseOtherGame(client, session, 'blind-test')) {
      return;
    }
    const player = await this.playerService.findById(data.playerId);
    if (!player || player.sessionId !== data.sessionId || player.leftAt) {
      client.emit(BlindTestEvents.ERROR, {
        message: 'Vous ne faites plus partie de cette partie',
      });
      return;
    }

    // Partie terminée : le client retrouve le classement final.
    if (session.endedAt) {
      client.emit(BlindTestEvents.GAME_STATE_SYNC, {
        session,
        players: await this.getPlayers(data.sessionId, session.hostPlayerId),
        isHost: false,
      });
      client.emit(
        BlindTestEvents.GAME_ENDED,
        await this.buildGameEnded(data.sessionId),
      );
      return;
    }

    await client.join(data.sessionId);
    await this.playerService.updateSocketId(data.playerId, client.id);
    if (!this.contexts.has(client.id)) {
      logGameEvent('blind-test', data.sessionId, 'connexion', data.playerId);
    }
    this.contexts.set(client.id, {
      playerId: data.playerId,
      sessionId: data.sessionId,
    });
    const newHostId = await this.membership.markReconnected(
      data.playerId,
      data.sessionId,
    );
    if (newHostId) {
      this.server
        .to(data.sessionId)
        .emit(BlindTestEvents.HOST_CHANGED, { hostPlayerId: newHostId });
    }

    const updatedSession = await this.sessionService.findOne(data.sessionId);
    const hostPlayerId = updatedSession?.hostPlayerId ?? null;
    const players = await this.getPlayers(data.sessionId, hostPlayerId);
    client.emit(BlindTestEvents.GAME_STATE_SYNC, {
      session: updatedSession,
      players,
      isHost: hostPlayerId === data.playerId,
    });

    // Le créateur de la partie, premier à rejoindre, en est l'animateur.
    await this.gameService.getOrCreateGame(data.sessionId, hostPlayerId);

    const joined = players.find((p) => p.id === data.playerId);
    this.server
      .to(data.sessionId)
      .emit(BlindTestEvents.PLAYER_JOINED, { player: joined, players });
    await this.emitState(data.sessionId);
  }

  /**
   * Simple coupure : le joueur reste inscrit, seul son `socketId` est libéré.
   * Un animateur coupé reste animateur. Le départ définitif passe par
   * `LEAVE_GAME`.
   */
  async handleDisconnect(client: Socket): Promise<void> {
    const sessionId =
      this.contexts.get(client.id)?.sessionId ??
      (client.data as { sessionId?: string } | undefined)?.sessionId;
    if (!sessionId) {
      return;
    }
    await this.serializer.run(sessionId, () =>
      this.guarded(client, 'coupure', sessionId, () =>
        this.doDisconnect(client, sessionId),
      ),
    );
  }

  private async doDisconnect(client: Socket, sessionId: string): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (ctx) {
      logGameEvent('blind-test', sessionId, 'coupure', ctx.playerId);
    }
    this.contexts.delete(client.id);
    const player = await this.playerService.clearSocketId(client.id);
    if (!player || player.leftAt || (await this.isEnded(sessionId))) {
      return;
    }
    await this.membership.markDisconnected(
      player.id,
      sessionId,
      (id, hostPlayerId) => this.announceHostChange(id, hostPlayerId),
    );
    await this.broadcastPlayers(sessionId);
  }

  // -------------------------------------------------------------------------
  // Fin de partie et départs (mécanisme commun, décision 0002)
  // -------------------------------------------------------------------------

  @SubscribeMessage(BlindTestEvents.LEAVE_GAME)
  async handleLeaveGame(
    @ConnectedSocket() client: Socket,
  ): Promise<{ ok: boolean }> {
    const sessionId = this.contexts.get(client.id)?.sessionId;
    if (!sessionId) {
      return { ok: false };
    }
    let ok = false;
    await this.serializer.run(sessionId, () =>
      this.guarded(client, BlindTestEvents.LEAVE_GAME, sessionId, async () => {
        const ctx = this.contexts.get(client.id);
        if (!ctx) {
          return;
        }
        this.contexts.delete(client.id);
        await client.leave(ctx.sessionId);
        await this.processDeparture(ctx.sessionId, ctx.playerId);
        logGameEvent('blind-test', ctx.sessionId, 'départ', ctx.playerId);
        ok = true;
      }),
    );
    return { ok };
  }

  /** L'hôte ou l'animateur met fin à la partie. */
  @SubscribeMessage(BlindTestEvents.END_GAME)
  async handleEndGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, BlindTestEvents.END_GAME, async (ctx) => {
      if (await this.rejectIfEnded(client, ctx.sessionId)) {
        return;
      }
      const [session, game] = await Promise.all([
        this.sessionService.findOne(ctx.sessionId),
        this.gameService.findGame(ctx.sessionId),
      ]);
      const allowed =
        session?.hostPlayerId === ctx.playerId ||
        game?.animatorId === ctx.playerId;
      if (!allowed) {
        client.emit(BlindTestEvents.ERROR, {
          message: "Action réservée à l'hôte ou à l'animateur",
        });
        return;
      }
      await this.finishGame(ctx.sessionId);
    });
  }

  // -------------------------------------------------------------------------
  // Animateur
  // -------------------------------------------------------------------------

  @SubscribeMessage(BlindTestEvents.START_GAME)
  async handleStartGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, BlindTestEvents.START_GAME, async (ctx) => {
      if (await this.rejectIfEnded(client, ctx.sessionId)) {
        return;
      }
      await this.gameService.start(ctx.sessionId, ctx.playerId);
      logGameEvent('blind-test', ctx.sessionId, 'manche', ctx.playerId);
      await this.emitState(ctx.sessionId);
    });
  }

  @SubscribeMessage(BlindTestEvents.OPEN_BUZZERS)
  async handleOpen(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ExtractPayload,
  ): Promise<void> {
    await this.animatorAction(client, BlindTestEvents.OPEN_BUZZERS, (ctx) =>
      this.gameService.open(ctx.sessionId, ctx.playerId, data?.extractNumber),
    );
  }

  @SubscribeMessage(BlindTestEvents.MARK_CORRECT)
  async handleCorrect(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ExtractPayload,
  ): Promise<void> {
    await this.animatorAction(client, BlindTestEvents.MARK_CORRECT, (ctx) =>
      this.gameService.correct(
        ctx.sessionId,
        ctx.playerId,
        data?.extractNumber,
      ),
    );
  }

  @SubscribeMessage(BlindTestEvents.MARK_WRONG)
  async handleWrong(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ExtractPayload,
  ): Promise<void> {
    await this.animatorAction(client, BlindTestEvents.MARK_WRONG, (ctx) =>
      this.gameService.wrong(ctx.sessionId, ctx.playerId, data?.extractNumber),
    );
  }

  @SubscribeMessage(BlindTestEvents.SKIP_EXTRACT)
  async handleSkip(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ExtractPayload,
  ): Promise<void> {
    await this.animatorAction(client, BlindTestEvents.SKIP_EXTRACT, (ctx) =>
      this.gameService.skip(ctx.sessionId, ctx.playerId, data?.extractNumber),
    );
  }

  @SubscribeMessage(BlindTestEvents.NEXT_EXTRACT)
  async handleNext(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ExtractPayload,
  ): Promise<void> {
    await this.animatorAction(
      client,
      BlindTestEvents.NEXT_EXTRACT,
      async (ctx) => {
        const started = await this.gameService.next(
          ctx.sessionId,
          ctx.playerId,
          data?.extractNumber,
        );
        if (started) {
          logGameEvent('blind-test', ctx.sessionId, 'manche', ctx.playerId);
        }
        return started;
      },
    );
  }

  /** L'hôte devient animateur quand l'animateur est déconnecté. */
  @SubscribeMessage(BlindTestEvents.BECOME_ANIMATOR)
  async handleBecomeAnimator(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(
      client,
      BlindTestEvents.BECOME_ANIMATOR,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        const session = await this.sessionService.findOne(ctx.sessionId);
        if (session?.hostPlayerId !== ctx.playerId) {
          client.emit(BlindTestEvents.ERROR, {
            message: "Action réservée à l'hôte de la partie",
          });
          return;
        }
        if (
          await this.gameService.becomeAnimator(ctx.sessionId, ctx.playerId)
        ) {
          await this.emitState(ctx.sessionId);
        }
      },
    );
  }

  // -------------------------------------------------------------------------
  // Joueurs
  // -------------------------------------------------------------------------

  /**
   * Un buzz refusé (tardif, double, bloqué, animateur, extrait précédent) est
   * ignoré sans erreur : le client reçoit de toute façon l'état à jour.
   */
  @SubscribeMessage(BlindTestEvents.BUZZ)
  async handleBuzz(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ExtractPayload,
  ): Promise<void> {
    await this.animatorAction(client, BlindTestEvents.BUZZ, (ctx) =>
      this.gameService.buzz(ctx.sessionId, ctx.playerId, data?.extractNumber),
    );
  }

  // -------------------------------------------------------------------------
  // File par session
  // -------------------------------------------------------------------------

  /** Action de jeu : si elle a eu un effet, l'état complet part à tous. */
  private async animatorAction(
    client: Socket,
    event: string,
    action: (ctx: SocketContext) => Promise<boolean>,
  ): Promise<void> {
    await this.inSession(
      client,
      event,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        if (await action(ctx)) {
          await this.emitState(ctx.sessionId);
        }
      },
      'Session non rejointe',
    );
  }

  /**
   * Exécute une action du joueur dans la file de sa session. Le contexte est
   * relu au moment d'exécuter : si le joueur est parti ou coupé entre-temps,
   * l'action est abandonnée. Une erreur est renvoyée à ce seul client.
   */
  private async inSession(
    client: Socket,
    event: string,
    task: (ctx: SocketContext) => Promise<void>,
    notJoinedMessage?: string,
  ): Promise<void> {
    const queued = this.contexts.get(client.id);
    if (!queued) {
      if (notJoinedMessage) {
        client.emit(BlindTestEvents.ERROR, { message: notJoinedMessage });
      }
      return;
    }
    await this.serializer.run(queued.sessionId, () =>
      this.guarded(client, event, queued.sessionId, async () => {
        const ctx = this.contexts.get(client.id);
        if (ctx) {
          await task(ctx);
        }
      }),
    );
  }

  private async guarded(
    client: Socket,
    event: string,
    sessionId: string,
    action: () => Promise<void>,
  ): Promise<void> {
    // Lu avant l'action : une coupure ou un départ efface le contexte.
    const playerId = this.contexts.get(client.id)?.playerId;
    try {
      await action();
    } catch (error) {
      logGameError('blind-test', sessionId, event, playerId, error);
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Helpers privés
  // -------------------------------------------------------------------------

  private async emitState(sessionId: string): Promise<void> {
    this.server
      .to(sessionId)
      .emit(
        BlindTestEvents.STATE_UPDATED,
        await this.gameService.buildState(sessionId),
      );
  }

  private async broadcastPlayers(sessionId: string): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    const players = await this.getPlayers(
      sessionId,
      session?.hostPlayerId ?? null,
    );
    this.server
      .to(sessionId)
      .emit(BlindTestEvents.PLAYERS_UPDATED, { players });
  }

  private async announceHostChange(
    sessionId: string,
    hostPlayerId: string,
  ): Promise<void> {
    this.server
      .to(sessionId)
      .emit(BlindTestEvents.HOST_CHANGED, { hostPlayerId });
    await this.broadcastPlayers(sessionId);
  }

  private async isEnded(sessionId: string): Promise<boolean> {
    const session = await this.sessionService.findOne(sessionId);
    return !session || session.endedAt !== null;
  }

  private async rejectIfEnded(
    client: Socket,
    sessionId: string,
  ): Promise<boolean> {
    if (!(await this.isEnded(sessionId))) {
      return false;
    }
    client.emit(BlindTestEvents.ERROR, { message: 'La partie est terminée' });
    return true;
  }

  /**
   * Retire un joueur de la partie. Les buzzers rouvrent si c'était lui qui
   * avait la main ; si c'était l'animateur, l'hôte en place le remplace. Sous
   * 3 personnes en cours de partie, elle se termine.
   */
  private async processDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const outcome = await this.membership.leave(playerId, MIN_PEOPLE);
    if (!outcome || (await this.isEnded(sessionId))) {
      return;
    }
    this.server.to(sessionId).emit(BlindTestEvents.PLAYER_LEFT, { playerId });
    if (outcome.hostChanged && outcome.hostPlayerId) {
      this.server.to(sessionId).emit(BlindTestEvents.HOST_CHANGED, {
        hostPlayerId: outcome.hostPlayerId,
      });
    }

    const game = await this.gameService.findGame(sessionId);
    const started = BlindTestGameService.isStarted(game);
    if (outcome.remaining === 0 || (started && outcome.belowMinimum)) {
      await this.finishGame(sessionId);
      return;
    }
    const session = await this.sessionService.findOne(sessionId);
    await this.gameService.handleDeparture(
      sessionId,
      playerId,
      session?.hostPlayerId ?? null,
    );
    await this.emitState(sessionId);
  }

  /** Termine la partie : classement final diffusé, puis les sockets quittent la room. */
  private async finishGame(sessionId: string): Promise<void> {
    if (!(await this.membership.end(sessionId))) {
      return;
    }
    this.server
      .to(sessionId)
      .emit(BlindTestEvents.GAME_ENDED, await this.buildGameEnded(sessionId));
    this.server.in(sessionId).socketsLeave(sessionId);
  }

  private async buildGameEnded(
    sessionId: string,
  ): Promise<IBlindTestGameEnded> {
    const [session, scores, everyone] = await Promise.all([
      this.sessionService.findOne(sessionId),
      this.gameService.getFinalScores(sessionId),
      this.playerService.findAllBySessionId(sessionId),
    ]);
    const ranked = new Set(scores.map((s) => s.playerId));
    const players = everyone
      .filter((p) => ranked.has(p.id))
      .map((p) => this.toIPlayer(p, session?.hostPlayerId ?? null));
    return { scores, players };
  }

  private async getPlayers(
    sessionId: string,
    hostPlayerId: string | null,
  ): Promise<IPlayer[]> {
    const players = await this.playerService.findBySessionId(sessionId);
    return players.map((p) => this.toIPlayer(p, hostPlayerId));
  }

  private toIPlayer(player: Player, hostPlayerId: string | null): IPlayer {
    return {
      id: player.id,
      pseudo: player.pseudo,
      avatar: player.avatar,
      sessionId: player.sessionId,
      socketId: player.socketId,
      isHost: player.id === hostPlayerId,
    };
  }

  private emitError(client: Socket, error: unknown): void {
    const message =
      error instanceof Error ? error.message : 'Erreur inattendue du serveur';
    client.emit(BlindTestEvents.ERROR, { message });
  }
}

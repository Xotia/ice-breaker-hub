import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { logGameError, logGameEvent } from '../../../auth/membership/game-log';
import { SessionMembershipService } from '../../../auth/membership/session-membership.service';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { PlayerService } from '../../../auth/player/player.service';
import { refuseOtherGame } from '../../../auth/session/session-game';
import { SessionService } from '../../../auth/session/session.service';
import { getAllowedOrigins } from '../../../common/cors';
import { DevineTeteGame } from '../entities/devine-tete-game.entity';
import {
  DevineTeteState,
  endRound,
  initialState,
  markFound,
  removePlayer,
  setSettings,
  startRound,
} from './devine-tete.logic';
import { buildView } from './devine-tete.view';

interface SocketContext {
  playerId: string;
  sessionId: string;
}

/**
 * Namespace `/devine-tete`. Le serveur fait autorité : la manche est en base, un
 * rechargement rend le même nom. Après chaque changement, chaque joueur reçoit
 * son état complet par `game-state-sync`. Toute action passe par la file de la
 * session.
 */
@Injectable()
@WebSocketGateway({
  namespace: 'devine-tete',
  cors: { origin: getAllowedOrigins() },
})
export class DevineTeteGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  private server: Server;

  private readonly contexts = new Map<string, SocketContext>();

  constructor(
    @InjectRepository(DevineTeteGame)
    private readonly games: Repository<DevineTeteGame>,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
    private readonly membership: SessionMembershipService,
    private readonly serializer: SessionSerializer,
  ) {}

  @SubscribeMessage('join-session')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    if (!data?.sessionId || !data.playerId) {
      client.emit('error', { message: 'Session introuvable' });
      return;
    }
    // Posé tout de suite : une coupure qui suit rejoint la file de cette session.
    (client.data as { sessionId?: string }).sessionId = data.sessionId;
    await this.serializer.run(data.sessionId, () =>
      this.guarded(client, 'join-session', data.sessionId, () =>
        this.doJoin(client, data),
      ),
    );
  }

  private async doJoin(client: Socket, data: SocketContext): Promise<void> {
    const { sessionId, playerId } = data;
    if (client.disconnected) {
      return;
    }
    const session = await this.sessionService.findOne(sessionId);
    if (!session) {
      client.emit('error', { message: 'Session introuvable' });
      return;
    }
    if (refuseOtherGame(client, session, 'devine-tete')) {
      return;
    }
    const player = await this.playerService.findById(playerId);
    if (!player || player.sessionId !== sessionId || player.leftAt) {
      client.emit('error', {
        message: 'Vous ne faites plus partie de cette partie',
      });
      return;
    }
    // Partie terminée : le joueur retrouve le classement final.
    if (session.endedAt) {
      client.emit('game-state-sync', await this.viewFor(sessionId, playerId));
      return;
    }

    await client.join(sessionId);
    await this.playerService.updateSocketId(playerId, client.id);
    if (!this.contexts.has(client.id)) {
      logGameEvent('devine-tete', sessionId, 'connexion', playerId);
    }
    this.contexts.set(client.id, { playerId, sessionId });
    await this.membership.markReconnected(playerId, sessionId);
    await this.broadcast(sessionId);
  }

  /** Simple coupure : le joueur reste inscrit et garde son nom. */
  async handleDisconnect(client: Socket): Promise<void> {
    const sessionId =
      this.contexts.get(client.id)?.sessionId ??
      (client.data as { sessionId?: string } | undefined)?.sessionId;
    if (!sessionId) {
      return;
    }
    await this.serializer.run(sessionId, () =>
      this.guarded(client, 'coupure', sessionId, async () => {
        const ctx = this.contexts.get(client.id);
        if (ctx) {
          logGameEvent('devine-tete', sessionId, 'coupure', ctx.playerId);
        }
        this.contexts.delete(client.id);
        const player = await this.playerService.clearSocketId(client.id);
        if (!player || player.leftAt || (await this.isEnded(sessionId))) {
          return;
        }
        await this.membership.markDisconnected(player.id, sessionId, (id) =>
          this.broadcast(id),
        );
        await this.broadcast(sessionId);
      }),
    );
  }

  @SubscribeMessage('leave-game')
  async handleLeave(
    @ConnectedSocket() client: Socket,
  ): Promise<{ ok: boolean }> {
    let ok = false;
    await this.inSession(client, 'leave-game', async (ctx) => {
      this.contexts.delete(client.id);
      await client.leave(ctx.sessionId);
      const outcome = await this.membership.leave(ctx.playerId);
      logGameEvent('devine-tete', ctx.sessionId, 'départ', ctx.playerId);
      ok = true;
      if (!outcome || (await this.isEnded(ctx.sessionId))) {
        return;
      }
      if (outcome.remaining === 0) {
        await this.membership.end(ctx.sessionId);
        return;
      }
      await this.save(
        ctx.sessionId,
        removePlayer(await this.load(ctx.sessionId), ctx.playerId),
      );
      await this.broadcast(ctx.sessionId);
    });
    return { ok };
  }

  @SubscribeMessage('end-game')
  async handleEndGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, 'end-game', async (ctx) => {
      await this.requireHost(ctx);
      if (await this.membership.end(ctx.sessionId)) {
        await this.broadcast(ctx.sessionId);
        this.server.in(ctx.sessionId).socketsLeave(ctx.sessionId);
      }
    });
  }

  @SubscribeMessage('set-settings')
  async handleSettings(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { categories?: unknown; replayAfterYes?: unknown },
  ): Promise<void> {
    await this.hostAction(client, 'set-settings', (state) =>
      Promise.resolve(setSettings(state, data ?? {})),
    );
  }

  @SubscribeMessage('start-round')
  async handleStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { round?: unknown },
  ): Promise<void> {
    await this.hostAction(client, 'start-round', async (state, ctx) => {
      const players = await this.playerService.findBySessionId(ctx.sessionId);
      const next = startRound(
        state,
        players.map((p) => p.id),
        data?.round,
      );
      if (next) {
        logGameEvent('devine-tete', ctx.sessionId, 'manche', ctx.playerId);
      }
      return next;
    });
  }

  @SubscribeMessage('end-round')
  async handleEndRound(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { round?: unknown },
  ): Promise<void> {
    await this.hostAction(client, 'end-round', (state) =>
      Promise.resolve(endRound(state, data?.round)),
    );
  }

  @SubscribeMessage('found')
  async handleFound(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { round?: unknown },
  ): Promise<void> {
    await this.inSession(client, 'found', (ctx) =>
      this.apply(ctx.sessionId, (state) =>
        Promise.resolve(markFound(state, ctx.playerId, data?.round)),
      ),
    );
  }

  private async hostAction(
    client: Socket,
    event: string,
    change: (
      state: DevineTeteState,
      ctx: SocketContext,
    ) => Promise<DevineTeteState | null>,
  ): Promise<void> {
    await this.inSession(client, event, async (ctx) => {
      await this.requireHost(ctx);
      await this.apply(ctx.sessionId, (state) => change(state, ctx));
    });
  }

  /** Applique un changement ; `null` : action périmée, rien à dire. */
  private async apply(
    sessionId: string,
    change: (state: DevineTeteState) => Promise<DevineTeteState | null>,
  ): Promise<void> {
    if (await this.isEnded(sessionId)) {
      throw new BadRequestException('La partie est terminée');
    }
    const next = await change(await this.load(sessionId));
    if (next) {
      await this.save(sessionId, next);
      await this.broadcast(sessionId);
    }
  }

  private async requireHost(ctx: SocketContext): Promise<void> {
    const session = await this.sessionService.findOne(ctx.sessionId);
    if (session?.hostPlayerId !== ctx.playerId) {
      throw new BadRequestException("Action réservée à l'hôte de la partie");
    }
  }

  /** Le contexte est relu dans la file : le joueur a pu partir entre-temps. */
  private async inSession(
    client: Socket,
    event: string,
    task: (ctx: SocketContext) => Promise<void>,
  ): Promise<void> {
    const queued = this.contexts.get(client.id);
    if (!queued) {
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
    const playerId = this.contexts.get(client.id)?.playerId;
    try {
      await action();
    } catch (error) {
      logGameError('devine-tete', sessionId, event, playerId, error);
      client.emit('error', {
        message:
          error instanceof BadRequestException
            ? error.message
            : 'Erreur inattendue du serveur',
      });
    }
  }

  private async load(sessionId: string): Promise<DevineTeteState> {
    const game = await this.games.findOneBy({ sessionId });
    return game?.state ?? initialState();
  }

  private async save(sessionId: string, state: DevineTeteState): Promise<void> {
    await this.games.save({ sessionId, state });
  }

  private async isEnded(sessionId: string): Promise<boolean> {
    const session = await this.sessionService.findOne(sessionId);
    return !session || session.endedAt !== null;
  }

  private async viewFor(sessionId: string, playerId: string) {
    const [session, everyone, state] = await Promise.all([
      this.sessionService.findOne(sessionId),
      this.playerService.findAllBySessionId(sessionId),
      this.load(sessionId),
    ]);
    return buildView(
      state,
      everyone,
      {
        id: sessionId,
        hostPlayerId: session?.hostPlayerId ?? null,
        ended: !!session?.endedAt,
      },
      playerId,
    );
  }

  private async broadcast(sessionId: string): Promise<void> {
    for (const [socketId, ctx] of this.contexts) {
      if (ctx.sessionId === sessionId) {
        this.server
          .to(socketId)
          .emit('game-state-sync', await this.viewFor(sessionId, ctx.playerId));
      }
    }
  }
}

import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { OnModuleDestroy } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import {
  IPlayer,
  IRankKingGameEnded,
  IRankKingRoundEnded,
  RankKingEvents,
  RankKingPhase,
} from '@rank-king/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { refuseOtherGame } from '../../../auth/session/session-game';
import { logGameError, logGameEvent } from '../../../auth/membership/game-log';
import { SessionMembershipService } from '../../../auth/membership/session-membership.service';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { Player } from '../../../auth/entities/player.entity';
import { getAllowedOrigins } from '../../../common/cors';
import {
  RankKingGame,
  RankKingRoundState,
} from '../entities/rank-king-game.entity';
import { RankKingGameService } from './rank-king-game.service';
import { MIN_PLAYERS } from './rank-king.constants';

/** Contexte associé à un socket connecté (résolu au `join-session`). */
interface SocketContext {
  playerId: string;
  sessionId: string;
}

/**
 * Gateway WebSocket de Rank King (namespace `/rank-king`).
 *
 * Le serveur fait autorité. Une manche passe par RANKING (le Roi classe, seul
 * à connaître le thème), VOTE (les autres choisissent le thème parmi 4
 * propositions, minuteur serveur, fin anticipée quand tous ont voté) puis
 * REVEAL. Le thème n'est envoyé qu'au socket du Roi avant la révélation.
 * Le départ du Roi annule la manche, sans points.
 */
@WebSocketGateway({
  namespace: 'rank-king',
  cors: { origin: getAllowedOrigins() },
})
export class RankKingGateway implements OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer()
  private server: Server;

  /** socketId → { playerId, sessionId }, alimenté au join, nettoyé au disconnect. */
  private readonly contexts = new Map<string, SocketContext>();

  /** sessionId → minuteur de fin de vote. */
  private readonly voteTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  constructor(
    private readonly gameService: RankKingGameService,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
    private readonly membership: SessionMembershipService,
    private readonly serializer: SessionSerializer,
  ) {}

  onModuleDestroy(): void {
    for (const timer of this.voteTimers.values()) {
      clearTimeout(timer);
    }
    this.voteTimers.clear();
  }

  // -------------------------------------------------------------------------
  // Événements communs à tous les jeux
  // -------------------------------------------------------------------------

  @SubscribeMessage(RankKingEvents.JOIN_SESSION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    if (!data?.sessionId || !data.playerId) {
      client.emit(RankKingEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    // Posé tout de suite : une coupure qui suit rejoint la file de cette session.
    (client.data as { sessionId?: string }).sessionId = data.sessionId;
    await this.serializer.run(data.sessionId, () =>
      this.guarded(client, RankKingEvents.JOIN_SESSION, data.sessionId, () =>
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
      client.emit(RankKingEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    if (refuseOtherGame(client, session, 'rank-king')) {
      return;
    }
    const player = await this.playerService.findById(data.playerId);
    if (!player || player.sessionId !== data.sessionId || player.leftAt) {
      client.emit(RankKingEvents.ERROR, {
        message: 'Vous ne faites plus partie de cette partie',
      });
      return;
    }

    // Partie terminée : le client retrouve le classement final.
    if (session.endedAt) {
      client.emit(RankKingEvents.GAME_STATE_SYNC, {
        session,
        players: await this.getPlayers(data.sessionId, session.hostPlayerId),
        isHost: false,
      });
      client.emit(
        RankKingEvents.GAME_ENDED,
        await this.buildGameEnded(data.sessionId),
      );
      return;
    }

    await client.join(data.sessionId);
    await this.playerService.updateSocketId(data.playerId, client.id);
    if (!this.contexts.has(client.id)) {
      logGameEvent('rank-king', data.sessionId, 'connexion', data.playerId);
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
        .emit(RankKingEvents.HOST_CHANGED, { hostPlayerId: newHostId });
    }

    const updatedSession = await this.sessionService.findOne(data.sessionId);
    const hostPlayerId = updatedSession?.hostPlayerId ?? null;
    const players = await this.getPlayers(data.sessionId, hostPlayerId);
    client.emit(RankKingEvents.GAME_STATE_SYNC, {
      session: updatedSession,
      players,
      isHost: hostPlayerId === data.playerId,
    });

    const game = await this.gameService.getOrCreateGame(data.sessionId);
    client.emit(RankKingEvents.CONFIG_UPDATED, this.configPayload(game));

    const joined = players.find((p) => p.id === data.playerId);
    this.server
      .to(data.sessionId)
      .emit(RankKingEvents.PLAYER_JOINED, { player: joined, players });

    await this.resyncActiveRound(client, game, players, data.playerId);
    // Le vote n'attendait peut-être que ce joueur... ou plus personne.
    await this.resolveVoteIfComplete(data.sessionId);
  }

  /**
   * Simple coupure : le joueur reste inscrit, seul son `socketId` est libéré.
   * Le départ définitif passe par `LEAVE_GAME`.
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
      logGameEvent('rank-king', sessionId, 'coupure', ctx.playerId);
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
    await this.resolveVoteIfComplete(sessionId);
  }

  // -------------------------------------------------------------------------
  // Fin de partie et départs (mécanisme commun, décision 0002)
  // -------------------------------------------------------------------------

  @SubscribeMessage(RankKingEvents.LEAVE_GAME)
  async handleLeaveGame(
    @ConnectedSocket() client: Socket,
  ): Promise<{ ok: boolean }> {
    const sessionId = this.contexts.get(client.id)?.sessionId;
    if (!sessionId) {
      return { ok: false };
    }
    let ok = false;
    await this.serializer.run(sessionId, () =>
      this.guarded(client, RankKingEvents.LEAVE_GAME, sessionId, async () => {
        const ctx = this.contexts.get(client.id);
        if (!ctx) {
          return;
        }
        this.contexts.delete(client.id);
        await client.leave(ctx.sessionId);
        await this.processDeparture(ctx.sessionId, ctx.playerId);
        logGameEvent('rank-king', ctx.sessionId, 'départ', ctx.playerId);
        ok = true;
      }),
    );
    return { ok };
  }

  @SubscribeMessage(RankKingEvents.END_GAME)
  async handleEndGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, RankKingEvents.END_GAME, async (ctx) => {
      if (await this.assertHost(client, ctx.sessionId)) {
        await this.finishGame(ctx.sessionId);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Config (lobby)
  // -------------------------------------------------------------------------

  @SubscribeMessage(RankKingEvents.SET_CONFIG)
  async handleSetConfig(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { roundsSetting?: number | null; voteSeconds?: number | null },
  ): Promise<void> {
    await this.inSession(client, RankKingEvents.SET_CONFIG, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      // Chaque réglage est envoyé seul : l'autre ne doit pas être écrasé.
      const game =
        data?.voteSeconds !== undefined
          ? await this.gameService.updateVoteSeconds(
              ctx.sessionId,
              data.voteSeconds,
            )
          : await this.gameService.updateConfig(
              ctx.sessionId,
              data?.roundsSetting ?? null,
            );
      this.server
        .to(ctx.sessionId)
        .emit(RankKingEvents.CONFIG_UPDATED, this.configPayload(game));
    });
  }

  // -------------------------------------------------------------------------
  // Cycle de la manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(RankKingEvents.START_GAME)
  async handleStartGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, RankKingEvents.START_GAME, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const game = await this.gameService.getOrCreateGame(ctx.sessionId);
      if (RankKingGameService.isStarted(game)) {
        client.emit(RankKingEvents.ERROR, {
          message: 'La partie est déjà lancée',
        });
        return;
      }
      await this.launchRound(ctx.sessionId, ctx.playerId);
    });
  }

  /** Manche suivante ; après la dernière, termine la partie (classement final). */
  @SubscribeMessage(RankKingEvents.NEXT_ROUND)
  async handleNextRound(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, RankKingEvents.NEXT_ROUND, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const game = await this.gameService.getOrCreateGame(ctx.sessionId);
      if (game.round?.phase !== RankKingPhase.REVEAL) {
        client.emit(RankKingEvents.ERROR, {
          message: "La manche en cours n'est pas terminée",
        });
        return;
      }
      if (game.completedRounds >= game.totalRounds) {
        await this.finishGame(ctx.sessionId);
        return;
      }
      await this.launchRound(ctx.sessionId, ctx.playerId);
    });
  }

  @SubscribeMessage(RankKingEvents.SKIP_ROUND)
  async handleSkipRound(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, RankKingEvents.SKIP_ROUND, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      await this.cancelActiveRound(ctx.sessionId);
    });
  }

  @SubscribeMessage(RankKingEvents.SUBMIT_RANKING)
  async handleSubmitRanking(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; ranking: string[] },
  ): Promise<void> {
    await this.inSession(
      client,
      RankKingEvents.SUBMIT_RANKING,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        const round = await this.gameService.submitRanking(
          ctx.sessionId,
          data?.roundId,
          ctx.playerId,
          data?.ranking,
        );
        this.server.to(ctx.sessionId).emit(RankKingEvents.PHASE_CHANGED, {
          phase: round.phase,
          ranking: round.ranking,
          options: this.gameService.optionsOf(round),
          voteRemainingMs: RankKingGameService.voteRemainingMs(round),
        });
        this.scheduleVoteTimer(ctx.sessionId, round);
      },
      'Session non rejointe',
    );
  }

  @SubscribeMessage(RankKingEvents.CAST_VOTE)
  async handleCastVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; optionIndex: number },
  ): Promise<void> {
    await this.inSession(
      client,
      RankKingEvents.CAST_VOTE,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        const round = await this.gameService.castVote(
          ctx.sessionId,
          data?.roundId,
          ctx.playerId,
          data?.optionIndex,
        );
        this.server.to(ctx.sessionId).emit(RankKingEvents.VOTE_UPDATE, {
          hasVoted: Object.keys(round.votes),
        });
        await this.resolveVoteIfComplete(ctx.sessionId);
      },
      'Session non rejointe',
    );
  }

  /** L'hôte clôt le vote sans attendre ceux qui n'ont pas voté. */
  @SubscribeMessage(RankKingEvents.CLOSE_VOTE)
  async handleCloseVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    await this.inSession(client, RankKingEvents.CLOSE_VOTE, async (ctx) => {
      if (await this.assertHost(client, ctx.sessionId)) {
        // Sans effet si le vote est déjà clos ou la manche dépassée.
        await this.revealRound(ctx.sessionId, data?.roundId);
      }
    });
  }

  // -------------------------------------------------------------------------
  // File par session
  // -------------------------------------------------------------------------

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
        client.emit(RankKingEvents.ERROR, { message: notJoinedMessage });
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
      logGameError('rank-king', sessionId, event, playerId, error);
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Helpers privés
  // -------------------------------------------------------------------------

  /** Démarre une manche : la manche à tous (sans thème), le thème au Roi seul. */
  private async launchRound(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const round = await this.gameService.startRound(sessionId);
    logGameEvent('rank-king', sessionId, 'manche', playerId);
    const game = (await this.gameService.findGame(sessionId)) as RankKingGame;
    const session = await this.sessionService.findOne(sessionId);
    const players = await this.getPlayers(
      sessionId,
      session?.hostPlayerId ?? null,
    );
    this.server.to(sessionId).emit(RankKingEvents.ROUND_STARTED, {
      round: this.gameService.toRoundView(game, round, ''),
      players,
    });
    await this.emitThemeToKing(round);
  }

  /** Le thème part vers le seul socket du Roi, jamais vers la room. */
  private async emitThemeToKing(round: RankKingRoundState): Promise<void> {
    const king = await this.playerService.findById(round.kingId);
    if (king?.socketId) {
      this.server.to(king.socketId).emit(RankKingEvents.YOUR_THEME, {
        roundId: round.id,
        theme: this.gameService.themeOf(round),
      });
    }
  }

  /** Résout le vote en cours s'il n'attend plus personne. */
  private async resolveVoteIfComplete(sessionId: string): Promise<void> {
    if (await this.gameService.isVoteComplete(sessionId)) {
      const round = await this.gameService.getRound(sessionId);
      if (round) {
        await this.revealRound(sessionId, round.id);
      }
    }
  }

  /** Clôt le vote (tous ont voté, hôte, ou temps écoulé) et révèle la manche. */
  private async revealRound(
    sessionId: string,
    roundId: string,
    timeUp = false,
  ): Promise<void> {
    const round = await this.gameService.resolveVote(sessionId, roundId);
    if (!round) {
      return;
    }
    this.clearVoteTimer(sessionId);
    await this.emitRoundEnded(sessionId, round, timeUp);
  }

  /** Annule la manche active (Roi parti, ou « Passer cette manche » de l'hôte). */
  private async cancelActiveRound(sessionId: string): Promise<void> {
    const round = await this.gameService.cancelRound(sessionId);
    if (!round) {
      return;
    }
    this.clearVoteTimer(sessionId);
    await this.emitRoundEnded(sessionId, round);
  }

  private async emitRoundEnded(
    sessionId: string,
    round: RankKingRoundState,
    timeUp = false,
  ): Promise<void> {
    this.server.to(sessionId).emit(RankKingEvents.ROUND_ENDED, {
      ...(await this.buildRoundEnded(sessionId, round)),
      timeUp,
    });
  }

  private async buildRoundEnded(
    sessionId: string,
    round: RankKingRoundState,
  ): Promise<IRankKingRoundEnded> {
    const game = (await this.gameService.findGame(sessionId)) as RankKingGame;
    const participants = new Set(round.participantIds);
    const departedPlayers = (
      await this.playerService.findAllBySessionId(sessionId)
    )
      .filter((p) => p.leftAt && participants.has(p.id))
      .map((p) => this.toIPlayer(p, null));
    return {
      roundId: round.id,
      cancelled: round.cancelled,
      theme: this.gameService.themeOf(round),
      correctIndex: round.correctIndex,
      options: this.gameService.optionsOf(round),
      correctPlayerIds: round.correctPlayerIds,
      gains: RankKingGameService.toScores(round.gains),
      scores: RankKingGameService.toScores(game.scores),
      isLast: !round.cancelled && game.completedRounds >= game.totalRounds,
      departedPlayers,
    };
  }

  /**
   * Resynchronise un unique client (reconnexion, rechargement, arrivée tardive).
   * Le Roi retrouve son thème ; les autres jamais avant la révélation.
   */
  private async resyncActiveRound(
    client: Socket,
    game: RankKingGame,
    players: IPlayer[],
    playerId: string,
  ): Promise<void> {
    const round = game.round;
    if (!round) {
      return;
    }
    client.emit(RankKingEvents.ROUND_STARTED, {
      round: this.gameService.toRoundView(game, round, playerId),
      players,
    });
    if (round.phase === RankKingPhase.REVEAL) {
      client.emit(
        RankKingEvents.ROUND_ENDED,
        await this.buildRoundEnded(game.sessionId, round),
      );
    } else if (round.kingId === playerId) {
      client.emit(RankKingEvents.YOUR_THEME, {
        roundId: round.id,
        theme: this.gameService.themeOf(round),
      });
    }
  }

  // --- Minuteur de vote ---

  private scheduleVoteTimer(
    sessionId: string,
    round: RankKingRoundState,
  ): void {
    this.clearVoteTimer(sessionId);
    if (round.voteEndsAt === null) {
      return; // sans chrono : tous les votants, ou l'hôte, closent le vote
    }
    const delay = Math.max(0, round.voteEndsAt - Date.now());
    const timer = setTimeout(() => {
      this.voteTimers.delete(sessionId);
      // Dans la file de la session, comme toute modification de la partie.
      void this.serializer
        .run(sessionId, async () => {
          if (!(await this.isEnded(sessionId))) {
            await this.revealRound(sessionId, round.id, true);
          }
        })
        .catch((error: unknown) =>
          logGameError('rank-king', sessionId, 'chrono-vote', undefined, error),
        );
    }, delay);
    timer.unref?.();
    this.voteTimers.set(sessionId, timer);
  }

  private clearVoteTimer(sessionId: string): void {
    const timer = this.voteTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.voteTimers.delete(sessionId);
    }
  }

  // --- Joueurs, hôte, fin de partie ---

  private configPayload(game: RankKingGame): {
    roundsSetting: number | null;
    voteSeconds: number | null;
  } {
    return {
      roundsSetting: game.roundsSetting,
      voteSeconds: game.voteSeconds ?? null,
    };
  }

  private async broadcastPlayers(sessionId: string): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    const players = await this.getPlayers(
      sessionId,
      session?.hostPlayerId ?? null,
    );
    this.server.to(sessionId).emit(RankKingEvents.PLAYERS_UPDATED, { players });
  }

  private async announceHostChange(
    sessionId: string,
    hostPlayerId: string,
  ): Promise<void> {
    this.server
      .to(sessionId)
      .emit(RankKingEvents.HOST_CHANGED, { hostPlayerId });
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
    client.emit(RankKingEvents.ERROR, { message: 'La partie est terminée' });
    return true;
  }

  /**
   * Retire un joueur de la partie. Le départ du Roi annule la manche (sans
   * points) ; celui d'un votant retire son vote. Sous 4 joueurs en cours de
   * partie, elle se termine.
   */
  private async processDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const outcome = await this.membership.leave(playerId, MIN_PLAYERS);
    if (!outcome || (await this.isEnded(sessionId))) {
      return;
    }
    this.server.to(sessionId).emit(RankKingEvents.PLAYER_LEFT, { playerId });
    if (outcome.hostChanged && outcome.hostPlayerId) {
      this.server.to(sessionId).emit(RankKingEvents.HOST_CHANGED, {
        hostPlayerId: outcome.hostPlayerId,
      });
    }

    const game = await this.gameService.findGame(sessionId);
    const started = RankKingGameService.isStarted(game);
    if (outcome.remaining === 0 || (started && outcome.belowMinimum)) {
      await this.finishGame(sessionId);
      return;
    }
    if (!started) {
      return;
    }
    const result = await this.gameService.handleDeparture(sessionId, playerId);
    if (result.cancelled) {
      this.clearVoteTimer(sessionId);
      const round = await this.gameService.getRound(sessionId);
      if (round) {
        await this.emitRoundEnded(sessionId, round);
      }
    } else {
      if (result.voteChanged) {
        const round = await this.gameService.getRound(sessionId);
        this.server.to(sessionId).emit(RankKingEvents.VOTE_UPDATE, {
          hasVoted: Object.keys(round?.votes ?? {}),
        });
      }
      // Celui qui part était peut-être le dernier attendu.
      await this.resolveVoteIfComplete(sessionId);
    }
  }

  /**
   * Termine la partie : une manche en cours est abandonnée sans points, le
   * classement final est diffusé, puis les sockets quittent la room.
   */
  private async finishGame(sessionId: string): Promise<void> {
    if (!(await this.membership.end(sessionId))) {
      return;
    }
    this.clearVoteTimer(sessionId);
    this.server
      .to(sessionId)
      .emit(RankKingEvents.GAME_ENDED, await this.buildGameEnded(sessionId));
    this.server.in(sessionId).socketsLeave(sessionId);
  }

  private async buildGameEnded(sessionId: string): Promise<IRankKingGameEnded> {
    const [session, scores, everyone] = await Promise.all([
      this.sessionService.findOne(sessionId),
      this.gameService.getScores(sessionId),
      this.playerService.findAllBySessionId(sessionId),
    ]);
    const scorers = new Set(
      scores.filter((s) => s.points > 0).map((s) => s.playerId),
    );
    const players = everyone
      .filter((p) => !p.leftAt || scorers.has(p.id))
      .map((p) => this.toIPlayer(p, session?.hostPlayerId ?? null));
    return { scores, players };
  }

  private async assertHost(
    client: Socket,
    sessionId: string,
  ): Promise<boolean> {
    const ctx = this.contexts.get(client.id);
    const session = await this.sessionService.findOne(sessionId);
    if (session?.endedAt) {
      client.emit(RankKingEvents.ERROR, { message: 'La partie est terminée' });
      return false;
    }
    if (!ctx || !session || session.hostPlayerId !== ctx.playerId) {
      client.emit(RankKingEvents.ERROR, {
        message: "Action réservée à l'hôte de la partie",
      });
      return false;
    }
    return true;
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
    client.emit(RankKingEvents.ERROR, { message });
  }
}

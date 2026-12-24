import { BadRequestException } from '@nestjs/common';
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
  IPlayer,
  ISpyfallConfig,
  ISpyfallGameEnded,
  ISpyfallRole,
  ISpyfallRound,
  ISpyfallScore,
  SpyfallEvents,
  SpyfallPhase,
} from '@spyfall/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { refuseOtherGame } from '../../../auth/session/session-game';
import { logGameError, logGameEvent } from '../../../auth/membership/game-log';
import { SessionMembershipService } from '../../../auth/membership/session-membership.service';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { Player } from '../../../auth/entities/player.entity';
import { getAllowedOrigins } from '../../../common/cors';
import { SpyfallGame } from '../entities/spyfall-game.entity';
import { SpyfallRound } from '../entities/spyfall-round.entity';
import { SpyfallRole } from '../entities/spyfall-role.entity';
import { SpyfallGameService } from './spyfall-game.service';
import { MIN_PLAYERS } from './spyfall.constants';

/** Temps restant avant l'échéance : le client compte à partir de la réception. */
function remainingMs(endsAt: Date | null): number | null {
  return endsAt ? Math.max(0, endsAt.getTime() - Date.now()) : null;
}

/** Contexte associé à un socket connecté (résolu au `join-session`). */
interface SocketContext {
  playerId: string;
  sessionId: string;
}

/**
 * Gateway WebSocket du jeu Spyfall (namespace `/spyfall`).
 *
 * Le serveur fait autorité : il pilote la machine à états d'une manche
 * (ROLE_REVEAL → DISCUSSION → VOTE → BONUS_GUESS → ROUND_RESULTS ; la devinette
 * n'a lieu que si l'imposteur est désigné par le vote), le chrono facultatif de
 * discussion (`phaseEndsAt`) et le filtrage des rôles (l'imposteur ne reçoit
 * jamais le lieu, même dans le payload réseau — voir `SpyfallGameService`).
 *
 * Fin de partie et départs : mécanisme commun (décision 0002), comme Undercover.
 * L'hôte termine la partie à tout moment (`END_GAME`) ; elle se termine aussi
 * sous 3 joueurs une fois une manche lancée. Un départ (`LEAVE_GAME`) retire le
 * joueur ; si c'est l'imposteur, la manche est annulée sans points. Tout ce qui
 * modifie une partie passe par la file de sa session (`SessionSerializer`).
 */
@WebSocketGateway({
  namespace: 'spyfall',
  cors: { origin: getAllowedOrigins() },
})
export class SpyfallGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  private server: Server;

  /** socketId → { playerId, sessionId }, alimenté au join, nettoyé au disconnect. */
  private readonly contexts = new Map<string, SocketContext>();

  /** roundId → timer de fin de discussion (nettoyé à l'expiration / résolution). */
  private readonly discussionTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly gameService: SpyfallGameService,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
    private readonly membership: SessionMembershipService,
    private readonly serializer: SessionSerializer,
  ) {}

  // -------------------------------------------------------------------------
  // Événements obligatoires (communs à tous les jeux)
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.JOIN_SESSION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    if (!data?.sessionId || !data.playerId) {
      client.emit(SpyfallEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    // Posé tout de suite : une coupure qui suit rejoint la file de cette session
    // et passe après la jointure (voir `handleDisconnect`).
    (client.data as { sessionId?: string }).sessionId = data.sessionId;
    await this.serializer.run(data.sessionId, () =>
      this.guarded(client, SpyfallEvents.JOIN_SESSION, data.sessionId, () =>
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
      client.emit(SpyfallEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    if (refuseOtherGame(client, session, 'spyfall')) {
      return;
    }

    // Un joueur parti ne se reconnecte pas : son identité n'a plus cours.
    const player = await this.playerService.findById(data.playerId);
    if (!player || player.sessionId !== data.sessionId || player.leftAt) {
      client.emit(SpyfallEvents.ERROR, {
        message: 'Vous ne faites plus partie de cette partie',
      });
      return;
    }

    // Partie terminée : le client retrouve le classement final, sans rejoindre
    // la room ni reprendre de rôle.
    if (session.endedAt) {
      client.emit(SpyfallEvents.GAME_STATE_SYNC, {
        session,
        players: await this.getPlayers(data.sessionId, session.hostPlayerId),
        isHost: false,
      });
      client.emit(
        SpyfallEvents.GAME_ENDED,
        await this.buildGameEnded(data.sessionId),
      );
      return;
    }

    await client.join(data.sessionId);
    await this.playerService.updateSocketId(data.playerId, client.id);
    if (!this.contexts.has(client.id)) {
      logGameEvent('spyfall', data.sessionId, 'connexion', data.playerId);
    }
    this.contexts.set(client.id, {
      playerId: data.playerId,
      sessionId: data.sessionId,
    });
    // Annule le délai de grâce de l'hôte ; la main change si la partie n'avait
    // plus d'hôte, ou si l'hôte absent n'a pas pu être remplacé jusque-là.
    const newHostId = await this.membership.markReconnected(
      data.playerId,
      data.sessionId,
    );
    if (newHostId) {
      this.server
        .to(data.sessionId)
        .emit(SpyfallEvents.HOST_CHANGED, { hostPlayerId: newHostId });
    }

    const updatedSession = await this.sessionService.findOne(data.sessionId);
    const hostPlayerId = updatedSession?.hostPlayerId ?? null;
    const players = await this.getPlayers(data.sessionId, hostPlayerId);
    const isHost = hostPlayerId === data.playerId;

    client.emit(SpyfallEvents.GAME_STATE_SYNC, {
      session: updatedSession,
      players,
      isHost,
    });
    const game = await this.gameService.findGame(data.sessionId);
    client.emit(SpyfallEvents.CONFIG_UPDATED, this.toConfig(game));

    const joined = players.find((p) => p.id === data.playerId);
    this.server
      .to(data.sessionId)
      .emit(SpyfallEvents.PLAYER_JOINED, { player: joined, players });

    // (Re)connexion en cours de partie : renvoie l'état de la manche active
    // uniquement à ce client, pour qu'un rechargement de page ne le laisse pas
    // bloqué sur « Chargement de votre rôle… ».
    await this.resyncActiveRound(client, data.sessionId, data.playerId);
  }

  /**
   * Simple coupure (écran verrouillé, réseau perdu) : le joueur reste inscrit,
   * seul son `socketId` est libéré. Un hôte coupé garde son rôle pendant le
   * délai de grâce (voir `SessionMembershipService`). Le départ définitif passe
   * par `LEAVE_GAME`.
   */
  async handleDisconnect(client: Socket): Promise<void> {
    const sessionId =
      this.contexts.get(client.id)?.sessionId ??
      (client.data as { sessionId?: string } | undefined)?.sessionId;
    if (!sessionId) {
      return; // le socket n'a jamais tenté de rejoindre une partie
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
      logGameEvent('spyfall', sessionId, 'coupure', ctx.playerId);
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

    // Le vote n'attendait peut-être plus que ce joueur.
    await this.resolveVoteIfComplete(sessionId);
  }

  // -------------------------------------------------------------------------
  // Fin de partie et départs (mécanisme commun, voir décision 0002)
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.LEAVE_GAME)
  async handleLeaveGame(
    @ConnectedSocket() client: Socket,
  ): Promise<{ ok: boolean }> {
    const sessionId = this.contexts.get(client.id)?.sessionId;
    if (!sessionId) {
      return { ok: false };
    }
    let ok = false;
    await this.serializer.run(sessionId, () =>
      this.guarded(client, SpyfallEvents.LEAVE_GAME, sessionId, async () => {
        const ctx = this.contexts.get(client.id);
        if (!ctx) {
          return;
        }
        this.contexts.delete(client.id);
        await client.leave(ctx.sessionId);
        await this.processDeparture(ctx.sessionId, ctx.playerId);
        logGameEvent('spyfall', ctx.sessionId, 'départ', ctx.playerId);
        ok = true;
      }),
    );
    return { ok };
  }

  @SubscribeMessage(SpyfallEvents.END_GAME)
  async handleEndGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, SpyfallEvents.END_GAME, async (ctx) => {
      if (await this.assertHost(client, ctx.sessionId)) {
        await this.finishGame(ctx.sessionId);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Réglage (salle d'attente)
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.SET_CONFIG)
  async handleSetConfig(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { discussionMinutes?: unknown; rule?: unknown },
  ): Promise<void> {
    await this.inSession(client, SpyfallEvents.SET_CONFIG, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      if (data?.rule !== undefined) {
        await this.gameService.setRule(ctx.sessionId, data.rule);
      } else {
        await this.gameService.setDiscussionMinutes(
          ctx.sessionId,
          data?.discussionMinutes,
        );
      }
      const game = await this.gameService.findGame(ctx.sessionId);
      this.server
        .to(ctx.sessionId)
        .emit(SpyfallEvents.CONFIG_UPDATED, this.toConfig(game));
    });
  }

  // -------------------------------------------------------------------------
  // Cycle de la manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.START_GAME)
  async handleStartGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, SpyfallEvents.START_GAME, (ctx) =>
      this.launchRound(client, ctx),
    );
  }

  @SubscribeMessage(SpyfallEvents.NEXT_ROUND)
  async handleNextRound(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, SpyfallEvents.NEXT_ROUND, (ctx) =>
      this.launchRound(client, ctx),
    );
  }

  @SubscribeMessage(SpyfallEvents.START_DISCUSSION)
  async handleStartDiscussion(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    await this.inSession(
      client,
      SpyfallEvents.START_DISCUSSION,
      async (ctx) => {
        if (!(await this.assertHost(client, ctx.sessionId))) {
          return;
        }
        const round = await this.activeRoundOrThrow(
          ctx.sessionId,
          data.roundId,
        );
        const started = await this.gameService.startDiscussion(round.id);
        this.server.to(ctx.sessionId).emit(SpyfallEvents.PHASE_CHANGED, {
          phase: started.phase,
          phaseRemainingMs: remainingMs(started.phaseEndsAt),
        });
        this.scheduleDiscussionTimer(
          started.id,
          ctx.sessionId,
          started.phaseEndsAt,
        );
      },
    );
  }

  // -------------------------------------------------------------------------
  // Vote
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.START_VOTE)
  async handleStartVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    await this.inSession(client, SpyfallEvents.START_VOTE, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const round = await this.activeRoundOrThrow(ctx.sessionId, data.roundId);
      // Clic arrivé juste après la fin du chrono : le vote est déjà ouvert.
      if (round.phase === SpyfallPhase.VOTE) {
        return;
      }
      await this.openVote(round.id, ctx.sessionId);
    });
  }

  @SubscribeMessage(SpyfallEvents.CAST_VOTE)
  async handleCastVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; votedPlayerId: string },
  ): Promise<void> {
    await this.inSession(
      client,
      SpyfallEvents.CAST_VOTE,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        const round = await this.activeRoundOrThrow(
          ctx.sessionId,
          data.roundId,
        );
        await this.gameService.castVote(
          round.id,
          ctx.playerId,
          data.votedPlayerId,
        );
        await this.broadcastVoteProgress(ctx.sessionId, round.id);
        // Résolution automatique dès que tous les joueurs de la manche, encore
        // là et connectés, ont voté ; l'hôte peut aussi clore le vote lui-même.
        await this.resolveVoteIfComplete(ctx.sessionId);
      },
      'Session non rejointe',
    );
  }

  @SubscribeMessage(SpyfallEvents.RESOLVE_VOTES)
  async handleResolveVotes(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    await this.inSession(client, SpyfallEvents.RESOLVE_VOTES, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const round = await this.activeRoundOrThrow(ctx.sessionId, data.roundId);
      // Clic arrivé juste après la résolution : la discussion a déjà repris.
      if (
        round.rule === 'until-found' &&
        round.phase === SpyfallPhase.DISCUSSION
      ) {
        return;
      }
      await this.doResolveVotes(round.id, ctx.sessionId);
    });
  }

  // -------------------------------------------------------------------------
  // Bonus imposteur → fin de manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.BONUS_GUESS)
  async handleBonusGuess(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; guessedLocation: string },
  ): Promise<void> {
    await this.inSession(
      client,
      SpyfallEvents.BONUS_GUESS,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        const round = await this.activeRoundOrThrow(
          ctx.sessionId,
          data.roundId,
        );
        // Seul l'imposteur peut soumettre la devinette bonus.
        const role = await this.gameService.getRoleForPlayer(
          round.id,
          ctx.playerId,
        );
        if (!role.isImposter) {
          client.emit(SpyfallEvents.ERROR, {
            message: "Seul l'imposteur peut deviner le lieu",
          });
          return;
        }

        await this.gameService.submitBonusGuess(round.id, data.guessedLocation);
        await this.endRound(round.id, ctx.sessionId);
      },
      'Session non rejointe',
    );
  }

  @SubscribeMessage(SpyfallEvents.SKIP_GUESS)
  async handleSkipGuess(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    await this.inSession(client, SpyfallEvents.SKIP_GUESS, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const round = await this.activeRoundOrThrow(ctx.sessionId, data.roundId);
      await this.gameService.skipBonusGuess(round.id);
      await this.endRound(round.id, ctx.sessionId);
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
        client.emit(SpyfallEvents.ERROR, { message: notJoinedMessage });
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

  /** Renvoie à ce client l'erreur d'une action au lieu de la laisser remonter. */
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
      logGameError('spyfall', sessionId, event, playerId, error);
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Helpers privés
  // -------------------------------------------------------------------------

  /**
   * Démarre une manche (start-game / next-round) — réservé à l'hôte, refusé sur
   * une partie terminée (`assertHost`) ou si une manche est encore en jeu.
   */
  private async launchRound(client: Socket, ctx: SocketContext): Promise<void> {
    const sessionId = ctx.sessionId;
    if (!(await this.assertHost(client, sessionId))) {
      return;
    }
    const active = await this.gameService.getActiveRound(sessionId);
    if (active && active.phase !== SpyfallPhase.ROUND_RESULTS) {
      throw new BadRequestException('Une manche est déjà en cours');
    }
    const game = await this.gameService.getOrCreateGame(sessionId);
    const round = await this.gameService.startRound(game.id);
    logGameEvent('spyfall', sessionId, 'manche', ctx.playerId);
    const session = await this.sessionService.findOne(sessionId);
    const players = await this.getPlayers(
      sessionId,
      session?.hostPlayerId ?? null,
    );

    this.server.to(sessionId).emit(SpyfallEvents.ROUND_STARTED, {
      round: this.toClientRound(round, false),
      players,
    });

    await this.emitRoles(round.id, sessionId);
  }

  /** Résout le vote en cours s'il n'attend plus personne. */
  private async resolveVoteIfComplete(sessionId: string): Promise<void> {
    const round = await this.gameService.getActiveRound(sessionId);
    if (!round || round.phase !== SpyfallPhase.VOTE) {
      return;
    }
    if (await this.gameService.isVoteComplete(sessionId, round.id)) {
      await this.doResolveVotes(round.id, sessionId);
    }
  }

  /**
   * Résout le vote et diffuse le résultat (appelé par l'hôte ou en auto). Sans
   * imposteur désigné, pas de devinette : la manche est aussitôt révélée, ou la
   * discussion reprend sans que rien d'autre que l'annonce ne soit envoyé.
   */
  private async doResolveVotes(
    roundId: string,
    sessionId: string,
  ): Promise<void> {
    this.clearDiscussionTimer(roundId);
    const { resumed, ...result } = await this.gameService.resolveVotes(roundId);
    if (resumed) {
      this.server.to(sessionId).emit(SpyfallEvents.PHASE_CHANGED, {
        phase: resumed.phase,
        phaseRemainingMs: remainingMs(resumed.phaseEndsAt),
        notice: resumed.notice,
        eliminatedIds: resumed.eliminatedIds ?? [],
      });
      this.scheduleDiscussionTimer(roundId, sessionId, resumed.phaseEndsAt);
      return;
    }
    this.server.to(sessionId).emit(SpyfallEvents.VOTE_RESOLVED, result);
    if (!result.wasImposter) {
      await this.endRound(roundId, sessionId);
    }
  }

  /** Diffuse la progression du vote (qui a voté, jamais pour qui). */
  private async broadcastVoteProgress(
    sessionId: string,
    roundId: string,
  ): Promise<void> {
    const votes = await this.gameService.findVotes(roundId);
    this.server.to(sessionId).emit(SpyfallEvents.VOTE_UPDATE, {
      votesCount: votes.length,
      hasVoted: votes.map((v) => v.voterId),
    });
  }

  /** Révèle la manche (lieu, rôles, scores) à tous les joueurs. */
  private async endRound(roundId: string, sessionId: string): Promise<void> {
    this.clearDiscussionTimer(roundId);
    this.server
      .to(sessionId)
      .emit(
        SpyfallEvents.ROUND_ENDED,
        await this.buildRoundEndedPayload(roundId, sessionId),
      );
  }

  /** Construit le payload `round-ended` (manche entièrement révélée). */
  private async buildRoundEndedPayload(
    roundId: string,
    sessionId: string,
  ): Promise<{
    round: ISpyfallRound;
    roles: ISpyfallRole[];
    scores: ISpyfallScore[];
    departedPlayers: IPlayer[];
  }> {
    const { round, roles, scores } =
      await this.gameService.getRoundResult(roundId);
    const roleHolders = new Set(roles.map((r) => r.playerId));
    const departedPlayers = (
      await this.playerService.findAllBySessionId(sessionId)
    )
      .filter((p) => p.leftAt && roleHolders.has(p.id))
      .map((p) => this.toIPlayer(p, null));
    return {
      round: this.toClientRound(round, true),
      roles: roles.map((r) => this.toRevealedRole(r, round.location)),
      scores,
      departedPlayers,
    };
  }

  /**
   * Resynchronise un unique client sur la manche active (reconnexion / rechargement).
   * N'émet qu'à ce client — aucun impact sur les autres joueurs. En lobby (aucune
   * manche active), ne fait rien.
   */
  private async resyncActiveRound(
    client: Socket,
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const round = await this.gameService.getActiveRound(sessionId);
    if (!round) {
      return;
    }
    const session = await this.sessionService.findOne(sessionId);
    const players = await this.getPlayers(
      sessionId,
      session?.hostPlayerId ?? null,
    );
    const revealed = round.phase === SpyfallPhase.ROUND_RESULTS;

    // État de la manche (le client posera `round` — phase/timer inclus — et
    // naviguera vers la page de jeu). Le lieu n'est révélé qu'en fin de manche.
    client.emit(SpyfallEvents.ROUND_STARTED, {
      round: this.toClientRound(round, revealed),
      players,
    });

    // Rôle privé, filtré (l'imposteur ne reçoit ni lieu ni activité). Absent si le
    // joueur a rejoint après le début de la manche : il attendra la manche suivante.
    try {
      const role = await this.gameService.getRoleForPlayer(round.id, playerId);
      client.emit(SpyfallEvents.YOUR_ROLE, role);
    } catch {
      return; // pas de rôle pour cette manche : rien de plus à resynchroniser
    }

    if (round.phase === SpyfallPhase.VOTE) {
      const votes = await this.gameService.findVotes(round.id);
      client.emit(SpyfallEvents.VOTE_UPDATE, {
        votesCount: votes.length,
        hasVoted: votes.map((v) => v.voterId),
      });
    } else if (
      round.phase === SpyfallPhase.BONUS_GUESS ||
      round.phase === SpyfallPhase.ROUND_RESULTS
    ) {
      if (!round.cancelled) {
        const roles = await this.gameService.findRoles(round.id);
        const wasImposter =
          round.accusedPlayerId != null &&
          roles.some(
            (r) => r.playerId === round.accusedPlayerId && r.isImposter,
          );
        client.emit(SpyfallEvents.VOTE_RESOLVED, {
          accusedPlayerId: round.accusedPlayerId,
          wasImposter,
          scores: await this.gameService.getScores(sessionId),
        });
      }
      if (round.phase === SpyfallPhase.ROUND_RESULTS) {
        client.emit(
          SpyfallEvents.ROUND_ENDED,
          await this.buildRoundEndedPayload(round.id, sessionId),
        );
      }
    }
  }

  /** Diffuse la liste des joueurs (coupure ou retour d'un joueur, passation de l'hôte). */
  private async broadcastPlayers(sessionId: string): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    const players = await this.getPlayers(
      sessionId,
      session?.hostPlayerId ?? null,
    );
    this.server.to(sessionId).emit(SpyfallEvents.PLAYERS_UPDATED, { players });
  }

  /** Annonce un nouvel hôte à toute la partie (fin du délai de grâce). */
  private async announceHostChange(
    sessionId: string,
    hostPlayerId: string,
  ): Promise<void> {
    this.server
      .to(sessionId)
      .emit(SpyfallEvents.HOST_CHANGED, { hostPlayerId });
    await this.broadcastPlayers(sessionId);
  }

  /**
   * Retire un joueur de la partie. En pleine manche, ses votes sont retirés ; si
   * c'était l'imposteur, la manche est annulée (ou close sans bonus). Sous le
   * seuil de joueurs, une fois une manche lancée, la partie se termine.
   */
  private async processDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const outcome = await this.membership.leave(playerId, MIN_PLAYERS);
    if (!outcome || (await this.isEnded(sessionId))) {
      return;
    }
    this.server.to(sessionId).emit(SpyfallEvents.PLAYER_LEFT, { playerId });
    if (outcome.hostChanged && outcome.hostPlayerId) {
      this.server.to(sessionId).emit(SpyfallEvents.HOST_CHANGED, {
        hostPlayerId: outcome.hostPlayerId,
      });
    }

    // En salle d'attente la partie continue tant qu'il reste quelqu'un :
    // d'autres invités peuvent encore arriver.
    const game = await this.gameService.findGame(sessionId);
    const started = (game?.currentRoundNumber ?? 0) > 0;
    if (outcome.remaining === 0 || (started && outcome.belowMinimum)) {
      await this.finishGame(sessionId);
      return;
    }
    if (!started) {
      return;
    }

    const result = await this.gameService.handleDeparture(sessionId, playerId);
    if (!result.roundId) {
      return;
    }
    if (result.effect !== 'none') {
      await this.endRound(result.roundId, sessionId);
      return;
    }
    if (result.phase === SpyfallPhase.VOTE) {
      await this.broadcastVoteProgress(sessionId, result.roundId);
      // Le vote n'attendait plus que le partant : il se termine.
      await this.resolveVoteIfComplete(sessionId);
    }
  }

  /**
   * Termine la partie : une manche en cours est abandonnée sans points (son
   * minuteur est arrêté, et `endedAt` interdit toute suite), le classement final
   * est diffusé, puis les sockets quittent la room.
   */
  private async finishGame(sessionId: string): Promise<void> {
    if (!(await this.membership.end(sessionId))) {
      return;
    }
    const round = await this.gameService.getActiveRound(sessionId);
    if (round) {
      this.clearDiscussionTimer(round.id);
    }
    this.server
      .to(sessionId)
      .emit(SpyfallEvents.GAME_ENDED, await this.buildGameEnded(sessionId));
    this.server.in(sessionId).socketsLeave(sessionId);
  }

  /** Classement final : scores cumulés, pseudos des restants et des partis qui ont des points. */
  private async buildGameEnded(sessionId: string): Promise<ISpyfallGameEnded> {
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

  private async isEnded(sessionId: string): Promise<boolean> {
    const session = await this.sessionService.findOne(sessionId);
    return !session || session.endedAt !== null;
  }

  /** Refuse une action sur une partie terminée ; renvoie `true` si elle l'est. */
  private async rejectIfEnded(
    client: Socket,
    sessionId: string,
  ): Promise<boolean> {
    if (!(await this.isEnded(sessionId))) {
      return false;
    }
    client.emit(SpyfallEvents.ERROR, { message: 'La partie est terminée' });
    return true;
  }

  /** Manche active de la session ; refuse un identifiant de manche périmé. */
  private async activeRoundOrThrow(
    sessionId: string,
    roundId: string,
  ): Promise<SpyfallRound> {
    const round = await this.gameService.getActiveRound(sessionId);
    if (!round || round.id !== roundId) {
      throw new BadRequestException('Manche introuvable ou terminée');
    }
    return round;
  }

  /** Émet le rôle privé de chaque joueur connecté (jamais en broadcast room). */
  private async emitRoles(roundId: string, sessionId: string): Promise<void> {
    const players = await this.playerService.findBySessionId(sessionId);
    for (const player of players) {
      if (!player.socketId) {
        continue; // joueur non connecté : rien à émettre
      }
      const role = await this.gameService.getRoleForPlayer(roundId, player.id);
      this.server.to(player.socketId).emit(SpyfallEvents.YOUR_ROLE, role);
    }
  }

  /** Planifie la fin de discussion : passe en VOTE à `phaseEndsAt`. */
  private scheduleDiscussionTimer(
    roundId: string,
    sessionId: string,
    phaseEndsAt: Date | null,
  ): void {
    this.clearDiscussionTimer(roundId);
    if (!phaseEndsAt) {
      return;
    }
    const delay = Math.max(0, phaseEndsAt.getTime() - Date.now());
    const timer = setTimeout(() => {
      this.discussionTimers.delete(roundId);
      // Dans la file de la session, comme toute modification de la partie.
      void this.serializer
        .run(sessionId, () => this.onDiscussionEnded(roundId, sessionId))
        .catch((error: unknown) =>
          logGameError(
            'spyfall',
            sessionId,
            'chrono-discussion',
            undefined,
            error,
          ),
        );
    }, delay);
    timer.unref?.();
    this.discussionTimers.set(roundId, timer);
  }

  private clearDiscussionTimer(roundId: string): void {
    const timer = this.discussionTimers.get(roundId);
    if (timer) {
      clearTimeout(timer);
      this.discussionTimers.delete(roundId);
    }
  }

  /** Arrête le chrono, ouvre le vote et notifie les clients. */
  private async openVote(
    roundId: string,
    sessionId: string,
    timeUp = false,
  ): Promise<void> {
    const round = await this.gameService.startVote(roundId);
    this.clearDiscussionTimer(roundId);
    this.server.to(sessionId).emit(SpyfallEvents.PHASE_CHANGED, {
      phase: round.phase,
      phaseRemainingMs: null,
      // Vrai seulement quand le chrono s'est écoulé : le son de fin en dépend.
      timeUp,
    });
  }

  /** Fin du chrono de discussion. */
  private async onDiscussionEnded(
    roundId: string,
    sessionId: string,
  ): Promise<void> {
    if (await this.isEnded(sessionId)) {
      return;
    }
    try {
      await this.openVote(roundId, sessionId, true);
      this.server.to(sessionId).emit(SpyfallEvents.TIMER_ENDED, { roundId });
    } catch {
      // Manche déjà au vote, annulée ou supprimée : rien à faire.
    }
  }

  /** Vérifie que le demandeur est l'hôte de la session ; sinon émet une erreur. */
  private async assertHost(
    client: Socket,
    sessionId: string,
  ): Promise<boolean> {
    const ctx = this.contexts.get(client.id);
    const session = await this.sessionService.findOne(sessionId);
    if (session?.endedAt) {
      client.emit(SpyfallEvents.ERROR, { message: 'La partie est terminée' });
      return false;
    }
    if (!ctx || !session || session.hostPlayerId !== ctx.playerId) {
      client.emit(SpyfallEvents.ERROR, {
        message: "Action réservée à l'hôte de la partie",
      });
      return false;
    }
    return true;
  }

  /** Liste les joueurs de la session au format partagé `IPlayer` (avec `isHost`). */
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

  /**
   * Projette une manche pour le client. `location` reste masqué (`null`) tant que
   * la manche n'est pas révélée (fin de manche).
   */
  private toClientRound(
    round: SpyfallRound,
    revealLocation: boolean,
  ): ISpyfallRound {
    return {
      id: round.id,
      gameId: round.gameId,
      roundNumber: round.roundNumber,
      phase: round.phase,
      location: revealLocation ? round.location : null,
      phaseRemainingMs: remainingMs(round.phaseEndsAt),
      guessedLocation: round.guessedLocation,
      accusedPlayerId: round.accusedPlayerId,
      cancelled: round.cancelled,
      rule: round.rule,
      eliminatedIds: round.eliminatedIds ?? [],
      notice: round.notice,
    };
  }

  /** Réglages de la partie ; ceux par défaut tant qu'elle n'est pas créée. */
  private toConfig(game: SpyfallGame | null): ISpyfallConfig {
    return {
      discussionMinutes: game?.discussionMinutes ?? null,
      rule: game?.rule ?? 'until-found',
    };
  }

  /** Rôle entièrement révélé (fin de manche) : le lieu n'est pas masqué. */
  private toRevealedRole(role: SpyfallRole, location: string): ISpyfallRole {
    return {
      playerId: role.playerId,
      isImposter: role.isImposter,
      activity: role.activity,
      location: role.isImposter ? null : location,
    };
  }

  private emitError(client: Socket, error: unknown): void {
    const message =
      error instanceof Error ? error.message : 'Erreur inattendue du serveur';
    client.emit(SpyfallEvents.ERROR, { message });
  }
}

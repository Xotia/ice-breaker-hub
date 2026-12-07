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
  ISpyfallRole,
  ISpyfallRound,
  ISpyfallScore,
  SpyfallEvents,
  SpyfallPhase,
} from '@spyfall/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { Player } from '../../../auth/entities/player.entity';
import { getAllowedOrigins } from '../../../common/cors';
import { SpyfallRound } from '../entities/spyfall-round.entity';
import { SpyfallRole } from '../entities/spyfall-role.entity';
import { SpyfallGameService } from './spyfall-game.service';

/** Contexte associé à un socket connecté (résolu au `join-session`). */
interface SocketContext {
  playerId: string;
  sessionId: string;
}

/**
 * Gateway WebSocket du jeu Spyfall (namespace `/spyfall`).
 *
 * Le serveur fait autorité : il pilote la machine à états d'une manche
 * (ROLE_REVEAL → DISCUSSION → VOTE → BONUS_GUESS → ROUND_RESULTS), le timer de
 * discussion (`phaseEndsAt`) et le filtrage des rôles (l'imposteur ne reçoit
 * jamais le lieu, même dans le payload réseau — voir `SpyfallGameService`).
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
  ) {}

  // -------------------------------------------------------------------------
  // Événements obligatoires (communs à tous les jeux)
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.JOIN_SESSION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    const session = await this.sessionService.findOne(data.sessionId);
    if (!session) {
      client.emit(SpyfallEvents.ERROR, { message: 'Session introuvable' });
      return;
    }

    await client.join(data.sessionId);
    await this.playerService.updateSocketId(data.playerId, client.id);
    this.contexts.set(client.id, {
      playerId: data.playerId,
      sessionId: data.sessionId,
    });

    const updatedSession = await this.sessionService.findOne(data.sessionId);
    const hostPlayerId = updatedSession?.hostPlayerId ?? null;
    const players = await this.getPlayers(data.sessionId, hostPlayerId);
    const isHost = hostPlayerId === data.playerId;

    client.emit(SpyfallEvents.GAME_STATE_SYNC, {
      session: updatedSession,
      players,
      isHost,
    });

    const joined = players.find((p) => p.id === data.playerId);
    this.server
      .to(data.sessionId)
      .emit(SpyfallEvents.PLAYER_JOINED, { player: joined, players });

    // (Re)connexion en cours de partie : renvoie l'état de la manche active
    // uniquement à ce client, pour qu'un rechargement de page ne le laisse pas
    // bloqué sur « Chargement de votre rôle… ».
    await this.resyncActiveRound(client, data.sessionId, data.playerId);
  }

  async handleDisconnect(client: Socket): Promise<void> {
    this.contexts.delete(client.id);
    const player = await this.playerService.clearSocketId(client.id);
    if (!player) {
      return;
    }
    const sessionId = player.sessionId;

    // Réassignation de l'hôte si l'hôte se déconnecte : sinon les actions
    // réservées à l'hôte bloquent la partie. Le nouvel hôte est le premier
    // joueur encore connecté (null s'il n'en reste aucun).
    const session = await this.sessionService.findOne(sessionId);
    const hostLeft = session?.hostPlayerId === player.id;
    if (hostLeft) {
      const remaining = (
        await this.playerService.findBySessionId(sessionId)
      ).filter((p) => p.socketId);
      await this.sessionService.setHost(sessionId, remaining[0]?.id ?? null);
    }

    this.server
      .to(sessionId)
      .emit(SpyfallEvents.PLAYER_LEFT, { playerId: player.id });

    // Après un changement d'hôte, resynchronise `isHost` chez les clients connectés.
    if (hostLeft) {
      await this.syncHostToConnected(sessionId);
    }

    // Si l'imposteur se déconnecte pendant la phase bonus, on ne reste pas bloqué :
    // la manche se termine sans point bonus (GAME_RULES.md §Phase 3).
    await this.autoSkipBonusIfImposterLeft(sessionId, player.id);
  }

  // -------------------------------------------------------------------------
  // Cycle de la manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.START_GAME)
  async handleStartGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string },
  ): Promise<void> {
    await this.launchRound(client, data.sessionId);
  }

  @SubscribeMessage(SpyfallEvents.NEXT_ROUND)
  async handleNextRound(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string },
  ): Promise<void> {
    await this.launchRound(client, data.sessionId);
  }

  @SubscribeMessage(SpyfallEvents.START_DISCUSSION)
  async handleStartDiscussion(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx || !(await this.assertHost(client, ctx.sessionId))) {
      return;
    }
    try {
      const round = await this.gameService.startDiscussion(data.roundId);
      this.server.to(ctx.sessionId).emit(SpyfallEvents.PHASE_CHANGED, {
        phase: round.phase,
        phaseEndsAt: round.phaseEndsAt?.toISOString() ?? null,
      });
      this.scheduleDiscussionTimer(
        data.roundId,
        ctx.sessionId,
        round.phaseEndsAt,
      );
    } catch (error) {
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Vote
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.CAST_VOTE)
  async handleCastVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; votedPlayerId: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx) {
      client.emit(SpyfallEvents.ERROR, { message: 'Session non rejointe' });
      return;
    }
    try {
      await this.gameService.castVote(
        data.roundId,
        ctx.playerId,
        data.votedPlayerId,
      );

      const votes = await this.gameService.findVotes(data.roundId);
      const hasVoted = votes.map((v) => v.voterId);
      this.server.to(ctx.sessionId).emit(SpyfallEvents.VOTE_UPDATE, {
        votesCount: votes.length,
        hasVoted,
      });

      // Résolution automatique dès que tous les joueurs *connectés* ont voté.
      // (Compter tous les joueurs empêcherait la résolution auto si l'un s'est
      // déconnecté ; l'hôte peut toujours clore le vote manuellement.)
      const connected = (
        await this.playerService.findBySessionId(ctx.sessionId)
      ).filter((p) => p.socketId);
      if (connected.length > 0 && hasVoted.length >= connected.length) {
        await this.doResolveVotes(data.roundId, ctx.sessionId);
      }
    } catch (error) {
      this.emitError(client, error);
    }
  }

  @SubscribeMessage(SpyfallEvents.RESOLVE_VOTES)
  async handleResolveVotes(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx || !(await this.assertHost(client, ctx.sessionId))) {
      return;
    }
    try {
      await this.doResolveVotes(data.roundId, ctx.sessionId);
    } catch (error) {
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Bonus imposteur → fin de manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(SpyfallEvents.BONUS_GUESS)
  async handleBonusGuess(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; guessedLocation: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx) {
      client.emit(SpyfallEvents.ERROR, { message: 'Session non rejointe' });
      return;
    }
    try {
      // Seul l'imposteur peut soumettre la devinette bonus.
      const role = await this.gameService.getRoleForPlayer(
        data.roundId,
        ctx.playerId,
      );
      if (!role.isImposter) {
        client.emit(SpyfallEvents.ERROR, {
          message: "Seul l'imposteur peut deviner le lieu",
        });
        return;
      }

      await this.gameService.submitBonusGuess(
        data.roundId,
        data.guessedLocation,
      );
      await this.endRound(data.roundId, ctx.sessionId);
    } catch (error) {
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Helpers privés
  // -------------------------------------------------------------------------

  /** Démarre une manche (start-game / next-round) — réservé à l'hôte. */
  private async launchRound(client: Socket, sessionId: string): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx || !(await this.assertHost(client, sessionId))) {
      return;
    }
    try {
      const game = await this.gameService.getOrCreateGame(sessionId);
      const round = await this.gameService.startRound(game.id);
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
    } catch (error) {
      this.emitError(client, error);
    }
  }

  /** Résout le vote et diffuse le résultat (appelé par l'hôte ou en auto). */
  private async doResolveVotes(
    roundId: string,
    sessionId: string,
  ): Promise<void> {
    this.clearDiscussionTimer(roundId);
    const result = await this.gameService.resolveVotes(roundId);
    this.server.to(sessionId).emit(SpyfallEvents.VOTE_RESOLVED, result);
  }

  /** Révèle la manche (lieu, rôles, scores) à tous les joueurs. */
  private async endRound(roundId: string, sessionId: string): Promise<void> {
    this.server
      .to(sessionId)
      .emit(
        SpyfallEvents.ROUND_ENDED,
        await this.buildRoundEndedPayload(roundId),
      );
  }

  /** Construit le payload `round-ended` (manche entièrement révélée). */
  private async buildRoundEndedPayload(roundId: string): Promise<{
    round: ISpyfallRound;
    roles: ISpyfallRole[];
    scores: ISpyfallScore[];
  }> {
    const { round, roles, scores } =
      await this.gameService.getRoundResult(roundId);
    return {
      round: this.toClientRound(round, true),
      roles: roles.map((r) => this.toRevealedRole(r, round.location)),
      scores,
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
      const roles = await this.gameService.findRoles(round.id);
      const wasImposter =
        round.accusedPlayerId != null &&
        roles.some((r) => r.playerId === round.accusedPlayerId && r.isImposter);
      client.emit(SpyfallEvents.VOTE_RESOLVED, {
        accusedPlayerId: round.accusedPlayerId,
        wasImposter,
        scores: await this.gameService.getScores(sessionId),
      });
      if (round.phase === SpyfallPhase.ROUND_RESULTS) {
        client.emit(
          SpyfallEvents.ROUND_ENDED,
          await this.buildRoundEndedPayload(round.id),
        );
      }
    }
  }

  /** Re-émet `game-state-sync` à chaque joueur connecté (ex : changement d'hôte). */
  private async syncHostToConnected(sessionId: string): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    const hostPlayerId = session?.hostPlayerId ?? null;
    const players = await this.getPlayers(sessionId, hostPlayerId);
    for (const player of players) {
      if (!player.socketId) {
        continue;
      }
      this.server.to(player.socketId).emit(SpyfallEvents.GAME_STATE_SYNC, {
        session,
        players,
        isHost: hostPlayerId === player.id,
      });
    }
  }

  /**
   * Si le joueur déconnecté était l'imposteur de la manche active en phase
   * BONUS_GUESS, termine la manche automatiquement (sans point bonus).
   */
  private async autoSkipBonusIfImposterLeft(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const round = await this.gameService.getActiveRound(sessionId);
    if (!round || round.phase !== SpyfallPhase.BONUS_GUESS) {
      return;
    }
    const roles = await this.gameService.findRoles(round.id);
    const wasImposter = roles.some(
      (r) => r.playerId === playerId && r.isImposter,
    );
    if (!wasImposter) {
      return;
    }
    await this.gameService.skipBonusGuess(round.id);
    await this.endRound(round.id, sessionId);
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
      void this.onDiscussionEnded(roundId, sessionId);
    }, delay);
    this.discussionTimers.set(roundId, timer);
  }

  private clearDiscussionTimer(roundId: string): void {
    const timer = this.discussionTimers.get(roundId);
    if (timer) {
      clearTimeout(timer);
      this.discussionTimers.delete(roundId);
    }
  }

  /** Fin du timer de discussion : bascule en phase VOTE et notifie les clients. */
  private async onDiscussionEnded(
    roundId: string,
    sessionId: string,
  ): Promise<void> {
    try {
      const round = await this.gameService.startVote(roundId);
      this.server.to(sessionId).emit(SpyfallEvents.TIMER_ENDED, { roundId });
      this.server.to(sessionId).emit(SpyfallEvents.PHASE_CHANGED, {
        phase: round.phase,
        phaseEndsAt: null,
      });
    } catch {
      // Manche déjà résolue / supprimée : rien à faire.
    }
  }

  /** Vérifie que le demandeur est l'hôte de la session ; sinon émet une erreur. */
  private async assertHost(
    client: Socket,
    sessionId: string,
  ): Promise<boolean> {
    const ctx = this.contexts.get(client.id);
    const session = await this.sessionService.findOne(sessionId);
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
      phaseEndsAt: round.phaseEndsAt?.toISOString() ?? null,
      guessedLocation: round.guessedLocation,
      accusedPlayerId: round.accusedPlayerId,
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

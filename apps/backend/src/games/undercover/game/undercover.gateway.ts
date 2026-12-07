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
  IUndercoverRole,
  IUndercoverRound,
  IUndercoverScore,
  UndercoverEvents,
  UndercoverPhase,
} from '@undercover/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { Player } from '../../../auth/entities/player.entity';
import { getAllowedOrigins } from '../../../common/cors';
import { UndercoverRound } from '../entities/undercover-round.entity';
import { UndercoverRole } from '../entities/undercover-role.entity';
import { UndercoverGameService } from './undercover-game.service';

/** Contexte associé à un socket connecté (résolu au `join-session`). */
interface SocketContext {
  playerId: string;
  sessionId: string;
}

/**
 * Gateway WebSocket du jeu Undercover (namespace `/undercover`).
 *
 * Le serveur fait autorité : il pilote la machine à états d'une manche
 * (ROLE_REVEAL → DESCRIPTION → VOTE → [MRWHITE_GUESS] → ROUND_RESULTS, avec
 * retour possible en DESCRIPTION pour un nouveau tour) et le filtrage des
 * rôles (Mr. White ne reçoit jamais de mot, même dans le payload réseau — voir
 * `UndercoverGameService`). Aucun timer serveur : DESCRIPTION avance quand le
 * describer courant soumet, VOTE se résout automatiquement une fois tous les
 * joueurs actifs connectés ayant voté.
 */
@WebSocketGateway({
  namespace: 'undercover',
  cors: { origin: getAllowedOrigins() },
})
export class UndercoverGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  private server: Server;

  /** socketId → { playerId, sessionId }, alimenté au join, nettoyé au disconnect. */
  private readonly contexts = new Map<string, SocketContext>();

  constructor(
    private readonly gameService: UndercoverGameService,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
  ) {}

  // -------------------------------------------------------------------------
  // Événements obligatoires (communs à tous les jeux)
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.JOIN_SESSION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    const session = await this.sessionService.findOne(data.sessionId);
    if (!session) {
      client.emit(UndercoverEvents.ERROR, { message: 'Session introuvable' });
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

    client.emit(UndercoverEvents.GAME_STATE_SYNC, {
      session: updatedSession,
      players,
      isHost,
    });

    // Config courante (undercoverCount / mrWhiteEnabled) : ciblé, pas de
    // diffusion, pour que le lobby du joueur rejoignant affiche la bonne config
    // sans attendre un `SET_CONFIG` ultérieur de l'hôte.
    const game = await this.gameService.getOrCreateGame(data.sessionId);
    client.emit(UndercoverEvents.CONFIG_UPDATED, {
      undercoverCount: game.undercoverCount,
      mrWhiteEnabled: game.mrWhiteEnabled,
      onlineMode: game.onlineMode,
    });

    const joined = players.find((p) => p.id === data.playerId);
    this.server
      .to(data.sessionId)
      .emit(UndercoverEvents.PLAYER_JOINED, { player: joined, players });

    // (Re)connexion en cours de partie : renvoie l'état de la manche active
    // uniquement à ce client.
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
      .emit(UndercoverEvents.PLAYER_LEFT, { playerId: player.id });

    if (hostLeft) {
      await this.syncHostToConnected(sessionId);
    }
  }

  // -------------------------------------------------------------------------
  // Config (lobby)
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.SET_CONFIG)
  async handleSetConfig(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      sessionId: string;
      undercoverCount: number;
      mrWhiteEnabled: boolean;
      onlineMode: boolean;
    },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx || !(await this.assertHost(client, data.sessionId))) {
      return;
    }
    try {
      const game = await this.gameService.updateConfig(
        data.sessionId,
        data.undercoverCount,
        data.mrWhiteEnabled,
        data.onlineMode,
      );
      this.server.to(data.sessionId).emit(UndercoverEvents.CONFIG_UPDATED, {
        undercoverCount: game.undercoverCount,
        mrWhiteEnabled: game.mrWhiteEnabled,
        onlineMode: game.onlineMode,
      });
    } catch (error) {
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Cycle de la manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.START_GAME)
  async handleStartGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string },
  ): Promise<void> {
    await this.launchRound(client, data.sessionId);
  }

  @SubscribeMessage(UndercoverEvents.NEXT_ROUND)
  async handleNextRound(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string },
  ): Promise<void> {
    await this.launchRound(client, data.sessionId);
  }

  // -------------------------------------------------------------------------
  // Description
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.SUBMIT_DESCRIPTION)
  async handleSubmitDescription(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; turnNumber: number; text: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx) {
      client.emit(UndercoverEvents.ERROR, { message: 'Session non rejointe' });
      return;
    }
    try {
      const round = await this.gameService.getActiveRound(ctx.sessionId);
      if (!round || round.id !== data.roundId) {
        throw new Error('Manche introuvable ou terminée');
      }
      const turnNumber = round.currentTurnNumber;
      const result = await this.gameService.submitDescription(
        round.id,
        ctx.playerId,
        data.text,
      );
      this.server
        .to(ctx.sessionId)
        .emit(UndercoverEvents.DESCRIPTION_SUBMITTED, {
          playerId: ctx.playerId,
          turnNumber,
          text: data.text,
        });
      if (result.turnComplete) {
        this.server.to(ctx.sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
          phase: UndercoverPhase.VOTE,
          currentTurnNumber: turnNumber,
        });
      }
    } catch (error) {
      this.emitError(client, error);
    }
  }

  @SubscribeMessage(UndercoverEvents.SKIP_TO_VOTE)
  async handleSkipToVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx || !(await this.assertHost(client, ctx.sessionId))) {
      return;
    }
    try {
      const round = await this.gameService.forceVotePhase(data.roundId);
      this.server.to(ctx.sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
        phase: round.phase,
        currentTurnNumber: round.currentTurnNumber,
      });
    } catch (error) {
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Vote
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.CAST_VOTE)
  async handleCastVote(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { roundId: string; turnNumber: number; votedPlayerId: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx) {
      client.emit(UndercoverEvents.ERROR, { message: 'Session non rejointe' });
      return;
    }
    try {
      const round = await this.gameService.getActiveRound(ctx.sessionId);
      if (!round || round.id !== data.roundId) {
        throw new Error('Manche introuvable ou terminée');
      }
      // L'autorité serveur sur le numéro de tour évite les votes fantômes sur
      // un tour déjà résolu côté client (ex : reconnexion tardive).
      const turnNumber = round.currentTurnNumber;
      await this.gameService.castVote(
        round.id,
        turnNumber,
        ctx.playerId,
        data.votedPlayerId,
      );

      const votes = await this.gameService.getVotes(round.id, turnNumber);
      const hasVoted = votes.map((v) => v.voterId);
      this.server.to(ctx.sessionId).emit(UndercoverEvents.VOTE_UPDATE, {
        votesCount: votes.length,
        hasVoted,
      });

      // Résolution automatique dès que tous les joueurs *actifs* (non éliminés)
      // et *connectés* ont voté.
      const roles = await this.gameService.findRoles(round.id);
      const eliminatedIds = new Set(
        roles.filter((r) => r.eliminated).map((r) => r.playerId),
      );
      const activeConnected = (
        await this.playerService.findBySessionId(ctx.sessionId)
      ).filter((p) => p.socketId && !eliminatedIds.has(p.id));
      if (
        activeConnected.length > 0 &&
        hasVoted.length >= activeConnected.length
      ) {
        await this.doResolveVotes(round.id, turnNumber, ctx.sessionId);
      }
    } catch (error) {
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Devinette Mr. White → fin de manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.MRWHITE_GUESS)
  async handleMrWhiteGuess(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; guessedWord: string },
  ): Promise<void> {
    const ctx = this.contexts.get(client.id);
    if (!ctx) {
      client.emit(UndercoverEvents.ERROR, { message: 'Session non rejointe' });
      return;
    }
    try {
      // Seul Mr. White, une fois éliminé, peut soumettre la devinette.
      const role = await this.gameService.getRoleForPlayer(
        data.roundId,
        ctx.playerId,
      );
      if (role.role !== 'MRWHITE' || !role.eliminated) {
        client.emit(UndercoverEvents.ERROR, {
          message: 'Seul Mr. White (éliminé) peut deviner le mot civil',
        });
        return;
      }

      const result = await this.gameService.submitMrWhiteGuess(
        data.roundId,
        ctx.playerId,
        data.guessedWord,
      );
      this.server
        .to(ctx.sessionId)
        .emit(UndercoverEvents.MRWHITE_GUESS_RESULT, {
          playerId: ctx.playerId,
          correct: result.correct,
          guessedWord: result.guessedWord,
        });

      if (result.nextPhase === UndercoverPhase.ROUND_RESULTS) {
        await this.endRound(data.roundId, ctx.sessionId);
      } else {
        this.server.to(ctx.sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
          phase: result.nextPhase,
          currentTurnNumber: result.currentTurnNumber,
        });
      }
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

      // 1) ROLE_REVEAL : la manche démarre, chaque joueur reçoit son rôle privé.
      // `eliminatedPlayerIds` est toujours vide ici (manche qui démarre tout
      // juste) — voir `resyncActiveRound` pour le cas non-vide.
      this.server.to(sessionId).emit(UndercoverEvents.ROUND_STARTED, {
        round: this.toClientRound(round),
        players,
        eliminatedPlayerIds: [],
      });
      await this.emitRoles(round.id, sessionId);

      // 2) Bascule immédiate en DESCRIPTION : aucun timer, aucune action hôte
      // supplémentaire n'est prévue pour déclencher le premier tour (le seul
      // événement qui fait progresser la manche ensuite est la soumission de
      // description elle-même).
      const described = await this.gameService.startDescriptionPhase(round.id);
      this.server.to(sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
        phase: described.phase,
        currentTurnNumber: described.currentTurnNumber,
      });
    } catch (error) {
      this.emitError(client, error);
    }
  }

  /** Résout le vote d'un tour et diffuse le résultat (branchement de phase). */
  private async doResolveVotes(
    roundId: string,
    turnNumber: number,
    sessionId: string,
  ): Promise<void> {
    const result = await this.gameService.resolveVotes(roundId, turnNumber);
    this.server.to(sessionId).emit(UndercoverEvents.VOTE_RESOLVED, {
      eliminatedPlayerId: result.eliminatedPlayerId,
      roleOfEliminated: result.roleOfEliminated,
      tie: result.tie,
    });

    if (result.nextPhase === UndercoverPhase.ROUND_RESULTS) {
      await this.endRound(roundId, sessionId);
      return;
    }
    // MRWHITE_GUESS ou retour en DESCRIPTION (tour suivant) : simple changement
    // de phase, rien de plus à révéler à ce stade.
    this.server.to(sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
      phase: result.nextPhase,
      currentTurnNumber: result.currentTurnNumber,
    });
  }

  /** Révèle la manche (mots, rôles, vainqueur, scores) à tous les joueurs. */
  private async endRound(roundId: string, sessionId: string): Promise<void> {
    this.server
      .to(sessionId)
      .emit(
        UndercoverEvents.ROUND_ENDED,
        await this.buildRoundEndedPayload(roundId),
      );
  }

  /** Construit le payload `round-ended` (manche entièrement révélée). */
  private async buildRoundEndedPayload(roundId: string): Promise<{
    round: IUndercoverRound & { civilianWord: string; undercoverWord: string };
    roles: IUndercoverRole[];
    winner: string | null;
    scores: IUndercoverScore[];
  }> {
    const { round, roles, winner, scores } =
      await this.gameService.getRoundResult(roundId);
    return {
      round: {
        ...this.toClientRound(round),
        civilianWord: round.civilianWord,
        undercoverWord: round.undercoverWord,
      },
      roles: roles.map((r) => this.toRevealedRole(r)),
      winner,
      scores,
    };
  }

  /**
   * Resynchronise un unique client sur la manche active (reconnexion / rechargement).
   * N'émet qu'à ce client. En lobby (aucune manche active), ne fait rien.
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

    // Statut cumulé d'élimination (jamais l'identité/le rôle/le mot des
    // autres joueurs, qui restent masqués jusqu'à ROUND_ENDED) : sans cela,
    // un client qui recharge après 2+ éliminations ne réapprend, via les
    // branches ci-dessous, que la DERNIÈRE — voir note de livraison Bug 3.
    const rolesForElimination = await this.gameService.findRoles(round.id);
    const eliminatedPlayerIds = rolesForElimination
      .filter((r) => r.eliminated)
      .map((r) => r.playerId);

    client.emit(UndercoverEvents.ROUND_STARTED, {
      round: this.toClientRound(round),
      players,
      eliminatedPlayerIds,
    });

    // Rôle privé, filtré (Mr. White ne reçoit jamais de mot). Absent si le
    // joueur a rejoint après le début de la manche : il attendra la manche suivante.
    try {
      const role = await this.gameService.getRoleForPlayer(round.id, playerId);
      client.emit(UndercoverEvents.YOUR_ROLE, role);
    } catch {
      return; // pas de rôle pour cette manche : rien de plus à resynchroniser
    }

    if (round.phase === UndercoverPhase.DESCRIPTION) {
      const descriptions = await this.gameService.findDescriptions(
        round.id,
        round.currentTurnNumber,
      );
      for (const d of descriptions) {
        client.emit(UndercoverEvents.DESCRIPTION_SUBMITTED, {
          playerId: d.playerId,
          turnNumber: d.turnNumber,
          text: d.text,
        });
      }
    } else if (round.phase === UndercoverPhase.VOTE) {
      const votes = await this.gameService.getVotes(
        round.id,
        round.currentTurnNumber,
      );
      client.emit(UndercoverEvents.VOTE_UPDATE, {
        votesCount: votes.length,
        hasVoted: votes.map((v) => v.voterId),
      });
    } else if (
      round.phase === UndercoverPhase.MRWHITE_GUESS ||
      round.phase === UndercoverPhase.ROUND_RESULTS
    ) {
      const roles = await this.gameService.findRoles(round.id);
      const eliminated = roles.find(
        (r) => r.eliminated && r.eliminatedAtTurn === round.currentTurnNumber,
      );
      client.emit(UndercoverEvents.VOTE_RESOLVED, {
        eliminatedPlayerId: eliminated?.playerId ?? null,
        roleOfEliminated: eliminated?.role ?? null,
        tie: false,
      });
      if (round.phase === UndercoverPhase.ROUND_RESULTS) {
        client.emit(
          UndercoverEvents.ROUND_ENDED,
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
      this.server.to(player.socketId).emit(UndercoverEvents.GAME_STATE_SYNC, {
        session,
        players,
        isHost: hostPlayerId === player.id,
      });
    }
  }

  /** Émet le rôle privé de chaque joueur connecté (jamais en broadcast room). */
  private async emitRoles(roundId: string, sessionId: string): Promise<void> {
    const players = await this.playerService.findBySessionId(sessionId);
    for (const player of players) {
      if (!player.socketId) {
        continue; // joueur non connecté : rien à émettre
      }
      const role = await this.gameService.getRoleForPlayer(roundId, player.id);
      this.server.to(player.socketId).emit(UndercoverEvents.YOUR_ROLE, role);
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
      client.emit(UndercoverEvents.ERROR, {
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

  /** Projette une manche pour le client — ne porte jamais les mots (voir §types). */
  private toClientRound(round: UndercoverRound): IUndercoverRound {
    return {
      id: round.id,
      gameId: round.gameId,
      roundNumber: round.roundNumber,
      phase: round.phase,
      currentTurnNumber: round.currentTurnNumber,
      turnOrder: round.turnOrder,
    };
  }

  /** Rôle entièrement révélé (fin de manche) : le mot n'est pas masqué. */
  private toRevealedRole(role: UndercoverRole): IUndercoverRole {
    return {
      playerId: role.playerId,
      role: role.role,
      word: role.word,
      eliminated: role.eliminated,
    };
  }

  private emitError(client: Socket, error: unknown): void {
    const message =
      error instanceof Error ? error.message : 'Erreur inattendue du serveur';
    client.emit(UndercoverEvents.ERROR, { message });
  }
}

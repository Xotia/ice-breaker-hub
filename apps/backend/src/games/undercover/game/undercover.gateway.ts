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
  IUndercoverGameEnded,
  IUndercoverRole,
  IUndercoverRound,
  IUndercoverScore,
  UndercoverEvents,
  UndercoverPhase,
} from '@undercover/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { refuseOtherGame } from '../../../auth/session/session-game';
import { logGameError, logGameEvent } from '../../../auth/membership/game-log';
import { SessionMembershipService } from '../../../auth/membership/session-membership.service';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { Player } from '../../../auth/entities/player.entity';
import { getAllowedOrigins } from '../../../common/cors';
import { UndercoverRound } from '../entities/undercover-round.entity';
import { UndercoverRole } from '../entities/undercover-role.entity';
import { UndercoverGameService } from './undercover-game.service';
import type { DepartureResult } from './undercover-game.service';
import { MIN_PLAYERS } from './undercover.constants';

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
 * `UndercoverGameService`). Aucun timer serveur : DESCRIPTION avance quand
 * l'hôte clique « Passer au vote » (indices donnés à voix haute), VOTE se résout automatiquement une fois tous les
 * joueurs actifs connectés ayant voté. La partie se termine sur demande de
 * l'hôte (`END_GAME`) ou sous 3 joueurs ; un départ (`LEAVE_GAME`) en pleine
 * manche compte comme une élimination.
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
    private readonly membership: SessionMembershipService,
    private readonly serializer: SessionSerializer,
  ) {}

  // -------------------------------------------------------------------------
  // Événements obligatoires (communs à tous les jeux)
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.JOIN_SESSION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; sessionId: string },
  ): Promise<void> {
    if (!data?.sessionId || !data.playerId) {
      client.emit(UndercoverEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    // Posé tout de suite : une coupure qui suit rejoint la file de cette session
    // et passe après la jointure (voir `handleDisconnect`).
    (client.data as { sessionId?: string }).sessionId = data.sessionId;
    await this.serializer.run(data.sessionId, () =>
      this.guarded(client, UndercoverEvents.JOIN_SESSION, data.sessionId, () =>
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
      client.emit(UndercoverEvents.ERROR, { message: 'Session introuvable' });
      return;
    }
    if (refuseOtherGame(client, session, 'undercover')) {
      return;
    }

    // Un joueur parti ne se reconnecte pas : son identité n'a plus cours.
    const player = await this.playerService.findById(data.playerId);
    if (!player || player.sessionId !== data.sessionId || player.leftAt) {
      client.emit(UndercoverEvents.ERROR, {
        message: 'Vous ne faites plus partie de cette partie',
      });
      return;
    }

    // Partie terminée : le client retrouve le classement final, sans rejoindre
    // la room ni reprendre de rôle.
    if (session.endedAt) {
      client.emit(UndercoverEvents.GAME_STATE_SYNC, {
        session,
        players: await this.getPlayers(data.sessionId, session.hostPlayerId),
        isHost: false,
      });
      client.emit(
        UndercoverEvents.GAME_ENDED,
        await this.buildGameEnded(data.sessionId),
      );
      return;
    }

    await client.join(data.sessionId);
    await this.playerService.updateSocketId(data.playerId, client.id);
    if (!this.contexts.has(client.id)) {
      logGameEvent('undercover', data.sessionId, 'connexion', data.playerId);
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
    // Avant la synchro : le client voit alors le changement d'hôte (et affiche
    // l'avis) avant que la synchro ne lui dise qu'il l'est déjà.
    if (newHostId) {
      this.server
        .to(data.sessionId)
        .emit(UndercoverEvents.HOST_CHANGED, { hostPlayerId: newHostId });
    }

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
    });

    const joined = players.find((p) => p.id === data.playerId);
    this.server
      .to(data.sessionId)
      .emit(UndercoverEvents.PLAYER_JOINED, { player: joined, players });

    // (Re)connexion en cours de partie : renvoie l'état de la manche active
    // uniquement à ce client.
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
      logGameEvent('undercover', sessionId, 'coupure', ctx.playerId);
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

  @SubscribeMessage(UndercoverEvents.LEAVE_GAME)
  async handleLeaveGame(
    @ConnectedSocket() client: Socket,
  ): Promise<{ ok: boolean }> {
    const sessionId = this.contexts.get(client.id)?.sessionId;
    if (!sessionId) {
      return { ok: false };
    }
    let ok = false;
    await this.serializer.run(sessionId, () =>
      this.guarded(client, UndercoverEvents.LEAVE_GAME, sessionId, async () => {
        const ctx = this.contexts.get(client.id);
        if (!ctx) {
          return;
        }
        this.contexts.delete(client.id);
        await client.leave(ctx.sessionId);
        await this.processDeparture(ctx.sessionId, ctx.playerId);
        logGameEvent('undercover', ctx.sessionId, 'départ', ctx.playerId);
        ok = true;
      }),
    );
    return { ok };
  }

  @SubscribeMessage(UndercoverEvents.END_GAME)
  async handleEndGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, UndercoverEvents.END_GAME, async (ctx) => {
      if (await this.assertHost(client, ctx.sessionId)) {
        await this.finishGame(ctx.sessionId);
      }
    });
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
    },
  ): Promise<void> {
    await this.inSession(client, UndercoverEvents.SET_CONFIG, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const game = await this.gameService.updateConfig(
        ctx.sessionId,
        data.undercoverCount,
        data.mrWhiteEnabled,
      );
      this.server.to(ctx.sessionId).emit(UndercoverEvents.CONFIG_UPDATED, {
        undercoverCount: game.undercoverCount,
        mrWhiteEnabled: game.mrWhiteEnabled,
      });
    });
  }

  // -------------------------------------------------------------------------
  // Cycle de la manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.START_GAME)
  async handleStartGame(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, UndercoverEvents.START_GAME, (ctx) =>
      this.launchRound(client, ctx),
    );
  }

  @SubscribeMessage(UndercoverEvents.NEXT_ROUND)
  async handleNextRound(@ConnectedSocket() client: Socket): Promise<void> {
    await this.inSession(client, UndercoverEvents.NEXT_ROUND, (ctx) =>
      this.launchRound(client, ctx),
    );
  }

  // -------------------------------------------------------------------------
  // Indices (à voix haute) : l'hôte, éliminé ou non, passe au vote
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.SKIP_TO_VOTE)
  async handleSkipToVote(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string },
  ): Promise<void> {
    await this.inSession(client, UndercoverEvents.SKIP_TO_VOTE, async (ctx) => {
      if (!(await this.assertHost(client, ctx.sessionId))) {
        return;
      }
      const round = await this.gameService.forceVotePhase(data.roundId);
      this.server.to(ctx.sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
        phase: round.phase,
        currentTurnNumber: round.currentTurnNumber,
      });
    });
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
    await this.inSession(
      client,
      UndercoverEvents.CAST_VOTE,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
        const round = await this.gameService.getActiveRound(ctx.sessionId);
        if (!round || round.id !== data.roundId) {
          throw new BadRequestException('Manche introuvable ou terminée');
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
        this.server.to(ctx.sessionId).emit(UndercoverEvents.VOTE_UPDATE, {
          votesCount: votes.length,
          hasVoted: votes.map((v) => v.voterId),
        });

        // Résolution automatique dès que tous les joueurs *actifs* (non éliminés,
        // non partis) et *connectés* ont voté.
        await this.resolveVoteIfComplete(ctx.sessionId);
      },
      'Session non rejointe',
    );
  }

  // -------------------------------------------------------------------------
  // Devinette Mr. White → fin de manche
  // -------------------------------------------------------------------------

  @SubscribeMessage(UndercoverEvents.MRWHITE_GUESS)
  async handleMrWhiteGuess(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roundId: string; guessedWord: string },
  ): Promise<void> {
    await this.inSession(
      client,
      UndercoverEvents.MRWHITE_GUESS,
      async (ctx) => {
        if (await this.rejectIfEnded(client, ctx.sessionId)) {
          return;
        }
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
      },
      'Session non rejointe',
    );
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
        client.emit(UndercoverEvents.ERROR, { message: notJoinedMessage });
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
      logGameError('undercover', sessionId, event, playerId, error);
      this.emitError(client, error);
    }
  }

  // -------------------------------------------------------------------------
  // Helpers privés
  // -------------------------------------------------------------------------

  /**
   * Démarre une manche (start-game / next-round) — réservé à l'hôte, et refusé
   * sur une partie terminée (`assertHost` le vérifie).
   */
  private async launchRound(client: Socket, ctx: SocketContext): Promise<void> {
    const sessionId = ctx.sessionId;
    if (!(await this.assertHost(client, sessionId))) {
      return;
    }
    const game = await this.gameService.getOrCreateGame(sessionId);
    {
      const round = await this.gameService.startRound(game.id);
      logGameEvent('undercover', sessionId, 'manche', ctx.playerId);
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
      // événement qui fait progresser la manche ensuite est SKIP_TO_VOTE de l'hôte).
      const described = await this.gameService.startDescriptionPhase(round.id);
      this.server.to(sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
        phase: described.phase,
        currentTurnNumber: described.currentTurnNumber,
      });
    }
  }

  /** Résout le vote en cours s'il n'attend plus personne. */
  private async resolveVoteIfComplete(sessionId: string): Promise<void> {
    const round = await this.gameService.getActiveRound(sessionId);
    if (!round || round.phase !== UndercoverPhase.VOTE) {
      return;
    }
    if (
      await this.gameService.isVoteComplete(
        sessionId,
        round.id,
        round.currentTurnNumber,
      )
    ) {
      await this.doResolveVotes(round.id, round.currentTurnNumber, sessionId);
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
        await this.buildRoundEndedPayload(roundId, sessionId),
      );
  }

  /** Construit le payload `round-ended` (manche entièrement révélée). */
  private async buildRoundEndedPayload(
    roundId: string,
    sessionId: string,
  ): Promise<{
    round: IUndercoverRound & { civilianWord: string; undercoverWord: string };
    roles: IUndercoverRole[];
    winner: string | null;
    scores: IUndercoverScore[];
    departedPlayers: IPlayer[];
  }> {
    const { round, roles, winner, scores } =
      await this.gameService.getRoundResult(roundId);
    const roleHolders = new Set(roles.map((r) => r.playerId));
    const departedPlayers = (
      await this.playerService.findAllBySessionId(sessionId)
    )
      .filter((p) => p.leftAt && roleHolders.has(p.id))
      .map((p) => this.toIPlayer(p, null));
    return {
      round: {
        ...this.toClientRound(round),
        civilianWord: round.civilianWord,
        undercoverWord: round.undercoverWord,
      },
      roles: roles.map((r) => this.toRevealedRole(r)),
      winner,
      scores,
      departedPlayers,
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

    if (round.phase === UndercoverPhase.VOTE) {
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
      // Un parti n'est jamais désigné ni révélé avant la fin de la manche.
      const eliminated = roles.find(
        (r) =>
          r.eliminated &&
          !r.departed &&
          r.eliminatedAtTurn === round.currentTurnNumber,
      );
      client.emit(UndercoverEvents.VOTE_RESOLVED, {
        eliminatedPlayerId: eliminated?.playerId ?? null,
        roleOfEliminated: eliminated?.role ?? null,
        tie: false,
      });
      if (round.phase === UndercoverPhase.ROUND_RESULTS) {
        client.emit(
          UndercoverEvents.ROUND_ENDED,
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
    this.server
      .to(sessionId)
      .emit(UndercoverEvents.PLAYERS_UPDATED, { players });
  }

  /** Annonce un nouvel hôte à toute la partie (départ de l'hôte ou fin du délai de grâce). */
  private async announceHostChange(
    sessionId: string,
    hostPlayerId: string,
  ): Promise<void> {
    this.server
      .to(sessionId)
      .emit(UndercoverEvents.HOST_CHANGED, { hostPlayerId });
    await this.broadcastPlayers(sessionId);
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
    client.emit(UndercoverEvents.ERROR, { message: 'La partie est terminée' });
    return true;
  }

  /**
   * Retire un joueur de la partie. Un départ en pleine manche compte comme une
   * élimination ; sous le seuil de joueurs, la partie se termine.
   */
  private async processDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const outcome = await this.membership.leave(playerId, MIN_PLAYERS);
    if (!outcome || (await this.isEnded(sessionId))) {
      return;
    }
    this.server.to(sessionId).emit(UndercoverEvents.PLAYER_LEFT, { playerId });
    if (outcome.hostChanged && outcome.hostPlayerId) {
      this.server.to(sessionId).emit(UndercoverEvents.HOST_CHANGED, {
        hostPlayerId: outcome.hostPlayerId,
      });
    }

    // En salle d'attente la partie continue tant qu'il reste quelqu'un :
    // personne n'a de manche à perdre, et l'hôte peut la terminer lui-même.
    const game = await this.gameService.findGame(sessionId);
    const started = (game?.currentRoundNumber ?? 0) > 0;
    if (outcome.remaining === 0 || (started && outcome.belowMinimum)) {
      await this.finishGame(sessionId);
      return;
    }
    if (started) {
      await this.applyDeparture(
        sessionId,
        await this.gameService.handleDeparture(sessionId, playerId),
      );
    }
  }

  /** Diffuse les conséquences d'un départ sur la manche active. */
  private async applyDeparture(
    sessionId: string,
    result: DepartureResult,
  ): Promise<void> {
    if (!result.roundId || !result.phase) {
      return;
    }
    if (result.phaseChanged && result.phase === UndercoverPhase.ROUND_RESULTS) {
      await this.endRound(result.roundId, sessionId);
      return;
    }
    if (result.phaseChanged) {
      this.server.to(sessionId).emit(UndercoverEvents.PHASE_CHANGED, {
        phase: result.phase,
        currentTurnNumber: result.currentTurnNumber,
      });
      return;
    }
    if (result.phase === UndercoverPhase.VOTE) {
      const votes = await this.gameService.getVotes(
        result.roundId,
        result.currentTurnNumber,
      );
      this.server.to(sessionId).emit(UndercoverEvents.VOTE_UPDATE, {
        votesCount: votes.length,
        hasVoted: votes.map((v) => v.voterId),
      });
      // Le vote n'attendait plus que le partant : il se termine.
      if (
        await this.gameService.isVoteComplete(
          sessionId,
          result.roundId,
          result.currentTurnNumber,
        )
      ) {
        await this.doResolveVotes(
          result.roundId,
          result.currentTurnNumber,
          sessionId,
        );
      }
    }
  }

  /**
   * Termine la partie : une manche en cours est abandonnée sans points (aucun
   * point n'est attribué hors `finishRound`, et `endedAt` interdit toute suite),
   * le classement final est diffusé, puis les sockets quittent la room.
   */
  private async finishGame(sessionId: string): Promise<void> {
    if (!(await this.membership.end(sessionId))) {
      return;
    }
    this.server
      .to(sessionId)
      .emit(UndercoverEvents.GAME_ENDED, await this.buildGameEnded(sessionId));
    this.server.in(sessionId).socketsLeave(sessionId);
  }

  /** Classement final : scores cumulés, pseudos des restants et des partis qui ont des points. */
  private async buildGameEnded(
    sessionId: string,
  ): Promise<IUndercoverGameEnded> {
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
    if (session?.endedAt) {
      client.emit(UndercoverEvents.ERROR, {
        message: 'La partie est terminée',
      });
      return false;
    }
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
      mrWhiteGuess: round.mrWhiteGuess ?? null,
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

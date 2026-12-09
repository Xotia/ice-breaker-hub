import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Player } from '../entities/player.entity';
import { v4 as uuidv4 } from 'uuid';
import { SessionService } from '../session/session.service';

@Injectable()
export class PlayerService implements OnModuleInit {
  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * Au démarrage du serveur, aucune connexion n'existe : les `socketId` restés
   * en base feraient attendre des joueurs fantômes et bloqueraient leur pseudo.
   */
  async onModuleInit(): Promise<void> {
    await this.playerRepository
      .createQueryBuilder()
      .update()
      .set({ socketId: null })
      .execute();
  }

  async create(
    sessionId: string,
    pseudo: string,
    avatar: string,
  ): Promise<Player> {
    const session = await this.sessionService.findOne(sessionId);
    if (session?.endedAt) {
      throw new ConflictException('Cette partie est terminée.');
    }

    const existing = await this.playerRepository.findOne({
      where: { sessionId, pseudo },
    });

    if (!existing) {
      const player = this.playerRepository.create({
        id: uuidv4(),
        pseudo,
        avatar,
        sessionId,
        joinedAt: await this.nextJoinedAt(sessionId),
        leftAt: null,
      });
      const created = await this.playerRepository.save(player);
      await this.maybeAssignHost(sessionId, created.id);
      return created;
    }

    if (existing.socketId !== null) {
      throw new ConflictException(
        'Ce pseudo est déjà utilisé dans cette partie.',
      );
    }

    // Le pseudo appartient à un joueur absent : coupé (reconnexion) ou parti
    // (il revient comme un nouvel arrivant, à la fin de l'ordre d'arrivée).
    // On réutilise son id et on rafraîchit l'avatar (au cas où il aurait changé).
    const wasGone = existing.leftAt !== null;
    await this.playerRepository.update(existing.id, {
      avatar,
      ...(wasGone
        ? { leftAt: null, joinedAt: await this.nextJoinedAt(sessionId) }
        : {}),
    });
    const reclaimed = await this.playerRepository.findOne({
      where: { id: existing.id },
    });
    await this.maybeAssignHost(sessionId, existing.id);
    return reclaimed as Player;
  }

  /**
   * Date d'arrivée d'un nouveau joueur : maintenant, mais toujours au moins
   * 1 ms après le dernier arrivé, pour que l'ordre d'arrivée soit strict.
   */
  private async nextJoinedAt(sessionId: string): Promise<Date> {
    const last = await this.playerRepository.findOne({
      where: { sessionId },
      order: { joinedAt: 'DESC' },
    });
    const now = Date.now();
    const lastTime = last ? new Date(last.joinedAt).getTime() : 0;
    return new Date(Math.max(now, lastTime + 1));
  }

  /** Assigne l'hôte de la session au joueur donné si aucun hôte n'est encore défini. */
  private async maybeAssignHost(
    sessionId: string,
    playerId: string,
  ): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    if (session && !session.hostPlayerId) {
      await this.sessionService.setHost(sessionId, playerId);
    }
  }

  findById(id: string): Promise<Player | null> {
    return this.playerRepository.findOne({ where: { id } });
  }

  /** Joueurs encore dans la partie (non partis), dans l'ordre d'arrivée. */
  findBySessionId(sessionId: string): Promise<Player[]> {
    return this.playerRepository.find({
      where: { sessionId, leftAt: IsNull() },
      order: { joinedAt: 'ASC', id: 'ASC' },
    });
  }

  /** Tous les joueurs de la session, partis compris (noms du classement final). */
  findAllBySessionId(sessionId: string): Promise<Player[]> {
    return this.playerRepository.find({
      where: { sessionId },
      order: { joinedAt: 'ASC', id: 'ASC' },
    });
  }

  async updateSocketId(playerId: string, socketId: string): Promise<void> {
    await this.playerRepository.update(playerId, { socketId });
  }

  /** Marque le joueur parti et libère son socket. */
  async markLeft(playerId: string): Promise<void> {
    await this.playerRepository.update(playerId, {
      leftAt: new Date(),
      socketId: null,
    });
  }

  async clearSocketId(socketId: string): Promise<Player | null> {
    const player = await this.playerRepository.findOne({
      where: { socketId },
    });
    if (player) {
      await this.playerRepository.update(player.id, { socketId: null });
    }
    return player;
  }
}

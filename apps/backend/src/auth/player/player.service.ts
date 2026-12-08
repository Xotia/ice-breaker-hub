import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
    const existing = await this.playerRepository.findOne({
      where: { sessionId, pseudo },
    });

    if (!existing) {
      const player = this.playerRepository.create({
        id: uuidv4(),
        pseudo,
        avatar,
        sessionId,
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

    // Reconnexion : le joueur existe déjà mais est actuellement déconnecté.
    // On réutilise son id, on rafraîchit l'avatar (au cas où il aurait changé).
    await this.playerRepository.update(existing.id, { avatar });
    const reclaimed = await this.playerRepository.findOne({
      where: { id: existing.id },
    });
    await this.maybeAssignHost(sessionId, existing.id);
    return reclaimed as Player;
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

  findBySessionId(sessionId: string): Promise<Player[]> {
    return this.playerRepository.find({ where: { sessionId } });
  }

  async updateSocketId(playerId: string, socketId: string): Promise<void> {
    await this.playerRepository.update(playerId, { socketId });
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

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from '../entities/player.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PlayerService {
  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
  ) {}

  async create(
    sessionId: string,
    pseudo: string,
    avatar: string,
  ): Promise<Player> {
    const player = this.playerRepository.create({
      id: uuidv4(),
      pseudo,
      avatar,
      sessionId,
    });
    return this.playerRepository.save(player);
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

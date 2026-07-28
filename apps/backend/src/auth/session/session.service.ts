import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from '../entities/session.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  async create(): Promise<Session> {
    const session = this.sessionRepository.create({
      id: uuidv4().substring(0, 8).toUpperCase(),
    });
    return this.sessionRepository.save(session);
  }

  findOne(id: string): Promise<Session | null> {
    return this.sessionRepository.findOne({
      where: { id },
      relations: ['players', 'games'],
    });
  }

  async setHost(sessionId: string, hostPlayerId: string): Promise<void> {
    await this.sessionRepository.update(sessionId, { hostPlayerId });
  }

  async updateConfig(sessionId: string, nbCards: number): Promise<void> {
    await this.sessionRepository.update(sessionId, { nbCards });
  }
}

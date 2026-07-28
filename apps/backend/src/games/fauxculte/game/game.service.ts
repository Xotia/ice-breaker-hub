import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Game } from '../entities/game.entity';
import { Turn } from '../entities/turn.entity';
import { BuzzAttempt } from '../entities/buzz-attempt.entity';
import { CardService } from '../card/card.service';
import { SessionService } from '../../../auth/session/session.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class GameService {
  constructor(
    @InjectRepository(Game)
    private readonly gameRepository: Repository<Game>,
    @InjectRepository(Turn)
    private readonly turnRepository: Repository<Turn>,
    @InjectRepository(BuzzAttempt)
    private readonly buzzRepository: Repository<BuzzAttempt>,
    private readonly cardService: CardService,
    private readonly sessionService: SessionService,
  ) {}

  async createGame(sessionId: string): Promise<Game> {
    const session = await this.sessionService.findOne(sessionId);
    const nbCards = session?.nbCards ?? 20;
    const cards = await this.cardService.getRandom(nbCards);

    const game = await this.gameRepository.save(
      this.gameRepository.create({
        id: uuidv4(),
        sessionId,
        nbCards: cards.length,
        status: 'waiting',
        currentTurnIndex: 0,
      }),
    );

    const turns = cards.map((card, index) =>
      this.turnRepository.create({
        id: uuidv4(),
        gameId: game.id,
        cardId: card.id,
        order: index,
        status: 'pending',
      }),
    );
    await this.turnRepository.save(turns);

    return game;
  }

  findOne(gameId: string): Promise<Game | null> {
    return this.gameRepository.findOne({
      where: { id: gameId },
      relations: ['turns', 'turns.card'],
    });
  }

  async startGame(gameId: string): Promise<Game> {
    await this.gameRepository.update(gameId, {
      status: 'playing',
      startedAt: new Date(),
    });
    return this.gameRepository.findOne({
      where: { id: gameId },
    }) as Promise<Game>;
  }

  async endGame(gameId: string): Promise<void> {
    await this.gameRepository.update(gameId, {
      status: 'ended',
      endedAt: new Date(),
    });
  }

  async getCurrentTurn(gameId: string): Promise<Turn | null> {
    const game = await this.gameRepository.findOne({ where: { id: gameId } });
    if (!game) return null;
    return this.turnRepository.findOne({
      where: { gameId, order: game.currentTurnIndex },
      relations: ['card'],
    });
  }

  async revealTurn(turnId: string): Promise<Turn> {
    await this.turnRepository.update(turnId, {
      status: 'active',
      revealedAt: new Date(),
    });
    return this.turnRepository.findOne({
      where: { id: turnId },
      relations: ['card'],
    }) as Promise<Turn>;
  }

  async endTurn(turnId: string, winnerId?: string): Promise<void> {
    await this.turnRepository.update(turnId, {
      status: 'ended',
      winnerId: winnerId ?? null,
    });
  }

  async advanceTurn(gameId: string): Promise<Game> {
    const game = await this.gameRepository.findOne({ where: { id: gameId } });
    if (!game) throw new Error('Game not found');
    const nextIndex = game.currentTurnIndex + 1;
    await this.gameRepository.update(gameId, { currentTurnIndex: nextIndex });
    return { ...game, currentTurnIndex: nextIndex };
  }

  async recordBuzz(turnId: string, playerId: string): Promise<BuzzAttempt> {
    const buzz = this.buzzRepository.create({
      id: uuidv4(),
      turnId,
      playerId,
      buzzedAt: new Date(),
    });
    return this.buzzRepository.save(buzz);
  }

  async resolveAnswer(
    buzzId: string,
    answer: string,
    isCorrect: boolean,
  ): Promise<BuzzAttempt> {
    await this.buzzRepository.update(buzzId, { answer, isCorrect });
    return this.buzzRepository.findOne({
      where: { id: buzzId },
    }) as Promise<BuzzAttempt>;
  }

  async getTurnsWithBuzzes(gameId: string): Promise<Turn[]> {
    return this.turnRepository.find({
      where: { gameId },
      relations: ['card', 'buzzAttempts'],
      order: { order: 'ASC' },
    });
  }

  async getBuzzedPlayerIds(turnId: string): Promise<string[]> {
    const buzzes = await this.buzzRepository.find({ where: { turnId } });
    return buzzes.map((b) => b.playerId);
  }
}

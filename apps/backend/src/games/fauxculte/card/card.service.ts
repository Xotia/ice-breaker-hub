import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Card } from '../entities/card.entity';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class CardService implements OnModuleInit {
  private readonly logger = new Logger(CardService.name);

  constructor(
    @InjectRepository(Card)
    private readonly cardRepository: Repository<Card>,
  ) {}

  async onModuleInit(): Promise<void> {
    const count = await this.cardRepository.count();
    if (count === 0) {
      await this.seed();
    }
  }

  private async seed(): Promise<void> {
    // __dirname = dist/games/fauxculte/card/, assets copied to dist/games/fauxculte/cards/
    const filePath = path.join(__dirname, '..', 'cards', 'cards.json');
    if (!fs.existsSync(filePath)) {
      this.logger.warn('cards.json not found, skipping seed');
      return;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const cards = JSON.parse(raw) as Array<{
      critique: string;
      answer: string;
    }>;
    await this.cardRepository.save(cards);
    this.logger.log(`Seeded ${cards.length} cards`);
  }

  findAll(): Promise<Card[]> {
    return this.cardRepository.find();
  }

  findByIds(ids: number[]): Promise<Card[]> {
    return this.cardRepository.findByIds(ids);
  }

  async getRandom(count: number): Promise<Card[]> {
    const all = await this.cardRepository.find();
    const shuffled = all.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, all.length));
  }
}

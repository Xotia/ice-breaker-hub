import { Controller, Get } from '@nestjs/common';
import { CardService } from './card.service';
import { Card } from '../entities/card.entity';

@Controller('cards')
export class CardController {
  constructor(private readonly cardService: CardService) {}

  @Get()
  findAll(): Promise<Card[]> {
    return this.cardService.findAll();
  }
}

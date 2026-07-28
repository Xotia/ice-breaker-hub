import { Controller, Post, Get, Param } from '@nestjs/common';
import { GameService } from './game.service';
import { Game } from '../entities/game.entity';

@Controller('sessions/:sessionId/games')
export class GameController {
  constructor(private readonly gameService: GameService) {}

  @Post()
  create(@Param('sessionId') sessionId: string): Promise<Game> {
    return this.gameService.createGame(sessionId);
  }

  @Get(':gameId')
  findOne(@Param('gameId') gameId: string): Promise<Game | null> {
    return this.gameService.findOne(gameId);
  }
}

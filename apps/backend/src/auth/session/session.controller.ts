import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { SessionService } from './session.service';
import { Session } from '../entities/session.entity';
import { isGameId } from './session-game';

@Controller('sessions')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Post()
  create(@Body() body?: { game?: unknown }): Promise<Session> {
    const game = body?.game ?? null;
    if (game !== null && !isGameId(game)) {
      throw new BadRequestException('Jeu inconnu');
    }
    return this.sessionService.create(game);
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<Session> {
    const session = await this.sessionService.findOne(id);
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }
}

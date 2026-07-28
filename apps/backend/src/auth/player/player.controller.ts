import { Controller, Post, Body, Param } from '@nestjs/common';
import { PlayerService } from './player.service';
import { Player } from '../entities/player.entity';

@Controller('sessions/:sessionId/players')
export class PlayerController {
  constructor(private readonly playerService: PlayerService) {}

  @Post()
  join(
    @Param('sessionId') sessionId: string,
    @Body() body: { pseudo: string; avatar: string },
  ): Promise<Player> {
    return this.playerService.create(sessionId, body.pseudo, body.avatar);
  }
}

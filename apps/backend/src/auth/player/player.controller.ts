import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Post,
} from '@nestjs/common';
import { PlayerService } from './player.service';
import { Player } from '../entities/player.entity';

// Longueurs en unités UTF-16, comme `maxLength` et `.length` dans les accueils.
const PSEUDO_MIN = 2;
const PSEUDO_MAX = 20;
/** Un emoji composé ou une couleur `#rrggbb`. */
const AVATAR_MAX = 16;

@Controller('sessions/:sessionId/players')
export class PlayerController {
  constructor(private readonly playerService: PlayerService) {}

  @Post()
  join(
    @Param('sessionId') sessionId: string,
    @Body() body?: { pseudo?: unknown; avatar?: unknown },
  ): Promise<Player> {
    const pseudo = typeof body?.pseudo === 'string' ? body.pseudo.trim() : '';
    if (pseudo.length < PSEUDO_MIN || pseudo.length > PSEUDO_MAX) {
      throw new BadRequestException(
        `Le pseudo doit faire entre ${PSEUDO_MIN} et ${PSEUDO_MAX} caractères.`,
      );
    }
    const avatar = body?.avatar;
    if (typeof avatar !== 'string' || !avatar || avatar.length > AVATAR_MAX) {
      throw new BadRequestException('Avatar absent ou invalide.');
    }
    return this.playerService.create(sessionId, pseudo, avatar);
  }
}

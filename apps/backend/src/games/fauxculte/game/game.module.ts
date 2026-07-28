import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Game } from '../entities/game.entity';
import { Turn } from '../entities/turn.entity';
import { BuzzAttempt } from '../entities/buzz-attempt.entity';
import { GameService } from './game.service';
import { GameController } from './game.controller';
import { GameGateway } from './game.gateway';
import { CardModule } from '../card/card.module';
import { SessionModule } from '../../../auth/session/session.module';
import { PlayerModule } from '../../../auth/player/player.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Game, Turn, BuzzAttempt]),
    CardModule,
    SessionModule,
    PlayerModule,
  ],
  controllers: [GameController],
  providers: [GameService, GameGateway],
  exports: [GameService],
})
export class GameModule {}

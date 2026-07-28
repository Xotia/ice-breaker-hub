import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { SpyfallGame } from './entities/spyfall-game.entity';
import { SpyfallRound } from './entities/spyfall-round.entity';
import { SpyfallRole } from './entities/spyfall-role.entity';
import { SpyfallVote } from './entities/spyfall-vote.entity';
import { SpyfallScore } from './entities/spyfall-score.entity';
import { SpyfallGameService } from './game/spyfall-game.service';
import { SpyfallGateway } from './game/spyfall.gateway';
import { SpyfallController } from './spyfall.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SpyfallGame,
      SpyfallRound,
      SpyfallRole,
      SpyfallVote,
      SpyfallScore,
    ]),
    AuthModule, // fournit PlayerService + SessionService
  ],
  controllers: [SpyfallController],
  providers: [SpyfallGameService, SpyfallGateway],
  exports: [SpyfallGameService],
})
export class SpyfallModule {}

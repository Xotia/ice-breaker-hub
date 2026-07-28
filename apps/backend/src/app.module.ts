import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Session } from './auth/entities/session.entity';
import { Player } from './auth/entities/player.entity';
import { Card } from './games/fauxculte/entities/card.entity';
import { Game } from './games/fauxculte/entities/game.entity';
import { Turn } from './games/fauxculte/entities/turn.entity';
import { BuzzAttempt } from './games/fauxculte/entities/buzz-attempt.entity';
import { SpyfallGame } from './games/spyfall/entities/spyfall-game.entity';
import { SpyfallRound } from './games/spyfall/entities/spyfall-round.entity';
import { SpyfallRole } from './games/spyfall/entities/spyfall-role.entity';
import { SpyfallVote } from './games/spyfall/entities/spyfall-vote.entity';
import { SpyfallScore } from './games/spyfall/entities/spyfall-score.entity';
import { AuthModule } from './auth/auth.module';
import { FauxculteModule } from './games/fauxculte/fauxculte.module';
import { SpyfallModule } from './games/spyfall/spyfall.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: 'data.sqlite',
      entities: [
        Session,
        Player,
        Card,
        Game,
        Turn,
        BuzzAttempt,
        SpyfallGame,
        SpyfallRound,
        SpyfallRole,
        SpyfallVote,
        SpyfallScore,
      ],
      synchronize: true,
    }),
    AuthModule,
    FauxculteModule,
    SpyfallModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

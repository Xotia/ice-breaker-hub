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
import { UndercoverGame } from './games/undercover/entities/undercover-game.entity';
import { UndercoverRound } from './games/undercover/entities/undercover-round.entity';
import { UndercoverRole } from './games/undercover/entities/undercover-role.entity';
import { UndercoverVote } from './games/undercover/entities/undercover-vote.entity';
import { UndercoverScore } from './games/undercover/entities/undercover-score.entity';
import { RankKingGame } from './games/rank-king/entities/rank-king-game.entity';
import { BlindTestGame } from './games/blind-test/entities/blind-test-game.entity';
import { DevineTeteGame } from './games/devine-tete/entities/devine-tete-game.entity';
import { AuthModule } from './auth/auth.module';
import { FauxculteModule } from './games/fauxculte/fauxculte.module';
import { SpyfallModule } from './games/spyfall/spyfall.module';
import { UndercoverModule } from './games/undercover/undercover.module';
import { RankKingModule } from './games/rank-king/rank-king.module';
import { BlindTestModule } from './games/blind-test/blind-test.module';
import { DevineTeteModule } from './games/devine-tete/devine-tete.module';
import { AppController } from './app.controller';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: process.env.DATABASE_PATH || 'data.sqlite',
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
        UndercoverGame,
        UndercoverRound,
        UndercoverRole,
        UndercoverVote,
        UndercoverScore,
        RankKingGame,
        BlindTestGame,
        DevineTeteGame,
      ],
      synchronize: true,
    }),
    AuthModule,
    FauxculteModule,
    SpyfallModule,
    UndercoverModule,
    RankKingModule,
    BlindTestModule,
    DevineTeteModule,
  ],
  controllers: [AppController],
})
export class AppModule {}

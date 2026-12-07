import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { UndercoverGame } from './entities/undercover-game.entity';
import { UndercoverRound } from './entities/undercover-round.entity';
import { UndercoverRole } from './entities/undercover-role.entity';
import { UndercoverDescription } from './entities/undercover-description.entity';
import { UndercoverVote } from './entities/undercover-vote.entity';
import { UndercoverScore } from './entities/undercover-score.entity';
import { UndercoverGameService } from './game/undercover-game.service';
import { UndercoverGateway } from './game/undercover.gateway';

// Pas de contrôleur REST : la table des paires de mots (`undercover-word-pairs.ts`)
// ne doit jamais être exposée au client (déduction du mot par élimination).
@Module({
  imports: [
    TypeOrmModule.forFeature([
      UndercoverGame,
      UndercoverRound,
      UndercoverRole,
      UndercoverDescription,
      UndercoverVote,
      UndercoverScore,
    ]),
    AuthModule, // fournit PlayerService + SessionService
  ],
  providers: [UndercoverGameService, UndercoverGateway],
  exports: [UndercoverGameService],
})
export class UndercoverModule {}

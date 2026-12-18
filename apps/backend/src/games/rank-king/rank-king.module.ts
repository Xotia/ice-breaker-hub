import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { RankKingGame } from './entities/rank-king-game.entity';
import { RankKingGameService } from './game/rank-king-game.service';
import { RankKingGateway } from './game/rank-king.gateway';

// Pas de contrôleur REST : la liste des thèmes ne doit jamais être exposée au
// client (le thème d'une manche reste secret jusqu'à la révélation).
@Module({
  imports: [TypeOrmModule.forFeature([RankKingGame]), AuthModule],
  providers: [RankKingGameService, RankKingGateway],
  exports: [RankKingGameService],
})
export class RankKingModule {}

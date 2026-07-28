import { Module } from '@nestjs/common';
import { CardModule } from './card/card.module';
import { GameModule } from './game/game.module';

@Module({
  imports: [CardModule, GameModule],
  exports: [CardModule, GameModule],
})
export class FauxculteModule {}

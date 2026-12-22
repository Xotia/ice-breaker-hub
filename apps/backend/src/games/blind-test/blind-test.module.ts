import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { BlindTestGame } from './entities/blind-test-game.entity';
import { BlindTestGameService } from './game/blind-test-game.service';
import { BlindTestGateway } from './game/blind-test.gateway';

// Pas de contrôleur REST : tout passe par le namespace `/blind-test`.
@Module({
  imports: [TypeOrmModule.forFeature([BlindTestGame]), AuthModule],
  providers: [BlindTestGameService, BlindTestGateway],
  exports: [BlindTestGameService],
})
export class BlindTestModule {}

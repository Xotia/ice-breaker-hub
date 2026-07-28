import { Module } from '@nestjs/common';
import { SessionModule } from './session/session.module';
import { PlayerModule } from './player/player.module';

@Module({
  imports: [SessionModule, PlayerModule],
  exports: [SessionModule, PlayerModule],
})
export class AuthModule {}

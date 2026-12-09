import { Module } from '@nestjs/common';
import { SessionModule } from './session/session.module';
import { PlayerModule } from './player/player.module';
import { SessionMembershipService } from './membership/session-membership.service';
import { SessionSerializer } from './membership/session-serializer';

@Module({
  imports: [SessionModule, PlayerModule],
  providers: [SessionMembershipService, SessionSerializer],
  exports: [
    SessionModule,
    PlayerModule,
    SessionMembershipService,
    SessionSerializer,
  ],
})
export class AuthModule {}

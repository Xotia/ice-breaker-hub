import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { DevineTeteGame } from './entities/devine-tete-game.entity';
import { DevineTeteGateway } from './game/devine-tete.gateway';

// Pas de contrôleur REST : tout passe par le namespace `/devine-tete`.
@Module({
  imports: [TypeOrmModule.forFeature([DevineTeteGame]), AuthModule],
  providers: [DevineTeteGateway],
})
export class DevineTeteModule {}

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { Player } from './player.entity';
import { Game } from '../../games/fauxculte/entities/game.entity';

@Entity()
export class Session {
  @PrimaryColumn()
  id: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ nullable: true })
  hostPlayerId: string;

  @Column({ default: 20 })
  nbCards: number;

  @OneToMany(() => Player, (player) => player.session)
  players: Player[];

  @OneToMany(() => Game, (game) => game.session)
  games: Game[];
}

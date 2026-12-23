import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { Player } from './player.entity';
import { Game } from '../../games/fauxculte/entities/game.entity';
import type { GameId } from '../session/session-game';

@Entity()
export class Session {
  @PrimaryColumn()
  id: string;

  @CreateDateColumn()
  createdAt: Date;

  /** Jeu qui a créé la session ; `null` si le créateur ne l'a pas dit. */
  @Column({ type: 'varchar', nullable: true })
  game: GameId | null;

  @Column({ nullable: true })
  hostPlayerId: string;

  /** Posé quand la partie est terminée (fin demandée par l'hôte, ou trop peu de joueurs). */
  @Column({ type: 'datetime', nullable: true })
  endedAt: Date | null;

  @Column({ default: 20 })
  nbCards: number;

  @OneToMany(() => Player, (player) => player.session)
  players: Player[];

  @OneToMany(() => Game, (game) => game.session)
  games: Game[];
}

import {
  Entity,
  PrimaryColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Game } from './game.entity';
import { Card } from './card.entity';
import { BuzzAttempt } from './buzz-attempt.entity';

@Entity()
export class Turn {
  @PrimaryColumn()
  id: string;

  @Column()
  gameId: string;

  @Column()
  cardId: number;

  @Column()
  order: number;

  @Column({ nullable: true })
  revealedAt: Date;

  @Column({ type: 'text', nullable: true })
  winnerId: string | null;

  @Column({ default: 'pending' })
  status: 'pending' | 'active' | 'ended';

  @ManyToOne(() => Game, (game) => game.turns)
  @JoinColumn({ name: 'gameId' })
  game: Game;

  @ManyToOne(() => Card)
  @JoinColumn({ name: 'cardId' })
  card: Card;

  @OneToMany(() => BuzzAttempt, (buzz) => buzz.turn)
  buzzAttempts: BuzzAttempt[];
}

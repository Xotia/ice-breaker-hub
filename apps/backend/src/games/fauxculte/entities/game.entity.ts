import {
  Entity,
  PrimaryColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Session } from '../../../auth/entities/session.entity';
import { Turn } from './turn.entity';

@Entity()
export class Game {
  @PrimaryColumn()
  id: string;

  @Column()
  sessionId: string;

  @Column()
  nbCards: number;

  @Column({ default: 'waiting' })
  status: 'waiting' | 'playing' | 'ended';

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  endedAt: Date;

  @Column({ default: 0 })
  currentTurnIndex: number;

  @ManyToOne(() => Session, (session) => session.games)
  @JoinColumn({ name: 'sessionId' })
  session: Session;

  @OneToMany(() => Turn, (turn) => turn.game)
  turns: Turn[];
}

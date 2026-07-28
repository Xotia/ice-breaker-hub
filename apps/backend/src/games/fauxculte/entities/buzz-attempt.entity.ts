import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Turn } from './turn.entity';

@Entity()
export class BuzzAttempt {
  @PrimaryColumn()
  id: string;

  @Column()
  turnId: string;

  @Column()
  playerId: string;

  @Column()
  buzzedAt: Date;

  @Column({ nullable: true })
  answer: string;

  @Column({ nullable: true })
  isCorrect: boolean;

  @ManyToOne(() => Turn, (turn) => turn.buzzAttempts)
  @JoinColumn({ name: 'turnId' })
  turn: Turn;
}

import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { UndercoverRound } from './undercover-round.entity';

// Vote d'un joueur pour un tour donné (une ligne par votant/tour). Table `undercover_vote`.
@Entity()
@Unique(['roundId', 'turnNumber', 'voterId'])
export class UndercoverVote {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  roundId: string;

  @Column()
  turnNumber: number;

  @Column()
  voterId: string;

  @Column()
  votedPlayerId: string;

  @ManyToOne(() => UndercoverRound, (round) => round.votes)
  @JoinColumn({ name: 'roundId' })
  round: UndercoverRound;
}

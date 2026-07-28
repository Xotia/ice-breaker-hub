import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { SpyfallRound } from './spyfall-round.entity';

// Vote d'un joueur pour une manche (une ligne par votant). Table `spyfall_vote`.
@Entity()
export class SpyfallVote {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  roundId: string;

  @Column()
  voterId: string;

  @Column()
  votedPlayerId: string;

  @ManyToOne(() => SpyfallRound, (round) => round.votes)
  @JoinColumn({ name: 'roundId' })
  round: SpyfallRound;
}

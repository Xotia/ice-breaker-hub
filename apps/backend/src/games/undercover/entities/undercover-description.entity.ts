import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UndercoverRound } from './undercover-round.entity';

// Description soumise par un joueur pour un tour donné. Table `undercover_description`.
@Entity()
export class UndercoverDescription {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  roundId: string;

  @Column()
  turnNumber: number;

  @Column()
  playerId: string;

  @Column()
  text: string;

  @ManyToOne(() => UndercoverRound, (round) => round.descriptions)
  @JoinColumn({ name: 'roundId' })
  round: UndercoverRound;
}

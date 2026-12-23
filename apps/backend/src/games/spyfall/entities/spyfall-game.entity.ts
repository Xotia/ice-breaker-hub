import {
  Column,
  Entity,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { SpyfallPhase, type SpyfallRule } from '@spyfall/shared';
import { Session } from '../../../auth/entities/session.entity';
import { SpyfallRound } from './spyfall-round.entity';

// État global d'une partie Spyfall : une par session.
// Règle d'or : entité préfixée `Spyfall` → table `spyfall_game`.
@Entity()
export class SpyfallGame {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  sessionId: string;

  @Column({ default: 0 })
  currentRoundNumber: number;

  @Column({ type: 'text', default: SpyfallPhase.LOBBY })
  status: SpyfallPhase;

  /** Chrono de discussion réglé par l'hôte ; `null` : sans chrono. */
  @Column({ type: 'integer', nullable: true, default: null })
  discussionMinutes: number | null;

  /** Règle d'accusation choisie par l'hôte. */
  @Column({ type: 'text', default: 'until-found' })
  rule: SpyfallRule;

  // Session partagée (une partie Spyfall pour une session).
  @OneToOne(() => Session)
  @JoinColumn({ name: 'sessionId' })
  session: Session;

  @OneToMany(() => SpyfallRound, (round) => round.game)
  rounds: SpyfallRound[];
}

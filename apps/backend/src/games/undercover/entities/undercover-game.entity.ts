import {
  Column,
  Entity,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { UndercoverPhase } from '@undercover/shared';
import { Session } from '../../../auth/entities/session.entity';
import { UndercoverRound } from './undercover-round.entity';

// État global d'une partie Undercover : une par session.
// Règle d'or : entité préfixée `Undercover` → table `undercover_game`.
@Entity()
export class UndercoverGame {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  sessionId: string;

  @Column({ default: 0 })
  currentRoundNumber: number;

  @Column({ type: 'text', default: UndercoverPhase.LOBBY })
  status: UndercoverPhase;

  // Config manuelle de l'hôte (pas de scaling automatique par nombre de joueurs).
  @Column({ default: 1 })
  undercoverCount: number;

  @Column({ default: false })
  mrWhiteEnabled: boolean;

  @Column({ default: false })
  onlineMode: boolean;

  // Session partagée (une partie Undercover pour une session).
  @OneToOne(() => Session)
  @JoinColumn({ name: 'sessionId' })
  session: Session;

  @OneToMany(() => UndercoverRound, (round) => round.game)
  rounds: UndercoverRound[];
}

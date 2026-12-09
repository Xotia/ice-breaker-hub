import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { UndercoverRoleName } from '@undercover/shared';
import { UndercoverRound } from './undercover-round.entity';

// Rôle d'un joueur pour une manche (une ligne par joueur). Table `undercover_role`.
@Entity()
export class UndercoverRole {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  roundId: string;

  @Column()
  playerId: string;

  @Column({ type: 'text' })
  role: UndercoverRoleName;

  // Mot tiré pour ce joueur ; toujours `null` pour MRWHITE.
  @Column({ type: 'text', nullable: true })
  word: string | null;

  @Column({ default: false })
  eliminated: boolean;

  // Le joueur a quitté la partie. Distinct de `eliminated` (qui, lui, sert au calcul
  // de victoire et vaut aussi pour un parti) : un parti n'est jamais désigné
  // comme éliminé par un vote, et ne retrouve ni rôle ni mot s'il revient.
  @Column({ default: false })
  departed: boolean;

  // Tour auquel le joueur a été éliminé (null tant que non éliminé).
  @Column({ type: 'int', nullable: true })
  eliminatedAtTurn: number | null;

  @ManyToOne(() => UndercoverRound, (round) => round.roles)
  @JoinColumn({ name: 'roundId' })
  round: UndercoverRound;
}

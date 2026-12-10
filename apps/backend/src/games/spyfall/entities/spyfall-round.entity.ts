import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { SpyfallPhase } from '@spyfall/shared';
import { SpyfallGame } from './spyfall-game.entity';
import { SpyfallRole } from './spyfall-role.entity';
import { SpyfallVote } from './spyfall-vote.entity';

// Une manche d'une partie Spyfall. Table `spyfall_round`.
@Entity()
export class SpyfallRound {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  gameId: string;

  @Column()
  roundNumber: number;

  @Column({ type: 'text', default: SpyfallPhase.ROLE_REVEAL })
  phase: SpyfallPhase;

  // Lieu tiré pour la manche. Jamais divulgué au client tant que la manche
  // n'est pas terminée (le filtrage se fait côté service/gateway).
  @Column()
  location: string;

  // Autorité serveur pour le timer : fin de la phase courante.
  @Column({ type: 'datetime', nullable: true })
  phaseEndsAt: Date | null;

  // Lieu deviné par l'imposteur (phase BONUS_GUESS), null tant que non soumis.
  @Column({ type: 'text', nullable: true })
  guessedLocation: string | null;

  // Joueur accusé à l'issue du vote, null tant que le vote n'est pas résolu.
  @Column({ type: 'text', nullable: true })
  accusedPlayerId: string | null;

  // Manche annulée sans points : l'imposteur a quitté la partie avant la fin du vote.
  @Column({ default: false })
  cancelled: boolean;

  @ManyToOne(() => SpyfallGame, (game) => game.rounds)
  @JoinColumn({ name: 'gameId' })
  game: SpyfallGame;

  @OneToMany(() => SpyfallRole, (role) => role.round)
  roles: SpyfallRole[];

  @OneToMany(() => SpyfallVote, (vote) => vote.round)
  votes: SpyfallVote[];
}

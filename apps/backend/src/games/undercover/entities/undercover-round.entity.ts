import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { UndercoverPhase } from '@undercover/shared';
import type {
  IUndercoverMrWhiteGuess,
  UndercoverWinner,
} from '@undercover/shared';
import { UndercoverGame } from './undercover-game.entity';
import { UndercoverRole } from './undercover-role.entity';
import { UndercoverVote } from './undercover-vote.entity';

// Une manche d'une partie Undercover. Table `undercover_round`.
@Entity()
export class UndercoverRound {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  gameId: string;

  @Column()
  roundNumber: number;

  @Column({ type: 'text', default: UndercoverPhase.ROLE_REVEAL })
  phase: UndercoverPhase;

  @Column({ default: 1 })
  currentTurnNumber: number;

  // Ordre des tours, mélangé une seule fois par manche. Les joueurs éliminés
  // sont simplement ignorés lors du parcours (jamais retirés du tableau).
  @Column('simple-json')
  turnOrder: string[];

  // Mots tirés pour la manche. Jamais divulgués au client tant que la manche
  // n'est pas terminée (le filtrage se fait côté service/gateway).
  @Column()
  civilianWord: string;

  @Column()
  undercoverWord: string;

  // Faction gagnante, fixée à la résolution qui termine la manche (vote décisif
  // ou devinette Mr. White correcte). `null` tant que la manche n'est pas
  // terminée. Persisté (plutôt que recalculé) car une devinette Mr. White
  // correcte peut donner la victoire aux infiltrés même quand le décompte brut
  // des rôles vivants ne l'indiquerait pas encore.
  @Column({ type: 'text', nullable: true })
  winner: UndercoverWinner | null;

  // Proposition de Mr. White, annoncée à tous jusqu'à la fin de la manche.
  @Column({ type: 'simple-json', nullable: true })
  mrWhiteGuess: IUndercoverMrWhiteGuess | null;

  @ManyToOne(() => UndercoverGame, (game) => game.rounds)
  @JoinColumn({ name: 'gameId' })
  game: UndercoverGame;

  @OneToMany(() => UndercoverRole, (role) => role.round)
  roles: UndercoverRole[];

  @OneToMany(() => UndercoverVote, (v) => v.round)
  votes: UndercoverVote[];
}

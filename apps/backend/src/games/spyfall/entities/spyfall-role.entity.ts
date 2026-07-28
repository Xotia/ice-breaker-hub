import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { SpyfallRound } from './spyfall-round.entity';

// Rôle d'un joueur pour une manche (une ligne par joueur). Table `spyfall_role`.
//
// Choix v1 : le statut imposteur est porté ici par joueur (`isImposter`) plutôt
// que par un unique `imposterPlayerId` sur la manche. Cela prépare le passage au
// multi-imposteurs sans migration destructive.
@Entity()
export class SpyfallRole {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  roundId: string;

  @Column()
  playerId: string;

  @Column({ default: false })
  isImposter: boolean;

  // Activité tirée pour ce joueur (unique dans la manche). Null pour l'imposteur.
  @Column({ type: 'text', nullable: true })
  activity: string | null;

  @ManyToOne(() => SpyfallRound, (round) => round.roles)
  @JoinColumn({ name: 'roundId' })
  round: SpyfallRound;
}

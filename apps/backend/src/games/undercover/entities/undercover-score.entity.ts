import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

// Score cumulé d'un joueur sur une session (une ligne par couple session/joueur).
// Table `undercover_score`. On ne touche pas à l'entité partagée `Player`.
@Entity()
@Unique(['sessionId', 'playerId'])
export class UndercoverScore {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  sessionId: string;

  @Column()
  playerId: string;

  @Column({ default: 0 })
  points: number;
}

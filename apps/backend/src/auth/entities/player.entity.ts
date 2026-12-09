import {
  Entity,
  PrimaryColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Session } from './session.entity';

@Entity()
@Unique(['sessionId', 'pseudo'])
export class Player {
  @PrimaryColumn()
  id: string;

  @Column()
  pseudo: string;

  @Column()
  avatar: string;

  @Column()
  sessionId: string;

  @Column({ type: 'text', nullable: true })
  socketId: string | null;

  /**
   * Ordre d'arrivée dans la session (successeur de l'hôte, ordre d'affichage).
   * Posé par le code avec une milliseconde d'écart au moins entre deux joueurs :
   * la valeur par défaut de SQLite n'a qu'une précision d'une seconde.
   */
  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  joinedAt: Date;

  /** Posé quand le joueur quitte définitivement la partie ; une simple coupure n'y touche pas. */
  @Column({ type: 'datetime', nullable: true })
  leftAt: Date | null;

  @ManyToOne(() => Session, (session) => session.players)
  @JoinColumn({ name: 'sessionId' })
  session: Session;
}

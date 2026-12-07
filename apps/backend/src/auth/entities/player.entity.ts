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

  @ManyToOne(() => Session, (session) => session.players)
  @JoinColumn({ name: 'sessionId' })
  session: Session;
}

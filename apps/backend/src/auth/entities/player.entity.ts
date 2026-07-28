import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Session } from './session.entity';

@Entity()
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

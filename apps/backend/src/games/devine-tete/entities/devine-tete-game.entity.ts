import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { DevineTeteState } from '../game/devine-tete.logic';

/** Une ligne par session : la manche en cours et le cumul des points. */
@Entity()
export class DevineTeteGame {
  @PrimaryColumn()
  sessionId: string;

  @Column({ type: 'simple-json' })
  state: DevineTeteState;
}

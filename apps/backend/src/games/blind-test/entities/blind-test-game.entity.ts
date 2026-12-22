import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { IBlindTestExtract } from '@blind-test/shared';

// Une partie Blind Test par session. Table `blind_test_game`.
//
// L'extrait en cours est stocké en JSON dans la partie : il n'existe que pour
// sa partie et change à chaque action, dans la file de la session. Rien n'y est
// secret (aucune musique, aucun titre).
@Entity()
export class BlindTestGame {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  sessionId: string;

  /**
   * Animateur de la partie : distinct de l'hôte. Il garde son rôle même si la
   * main d'hôte passe à un autre pendant qu'il écoute sa musique.
   */
  @Column({ type: 'text', nullable: true })
  animatorId: string | null;

  /** playerId → points. Les points d'un ancien joueur devenu animateur sont conservés mais non affichés. */
  @Column('simple-json')
  scores: Record<string, number>;

  /** `null` tant que le premier extrait n'est pas lancé. */
  @Column({ type: 'simple-json', nullable: true })
  extract: IBlindTestExtract | null;
}

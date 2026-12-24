import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { IRankKingRankedPlayer, RankKingPhase } from '@rank-king/shared';

/**
 * Manche en cours, stockée en JSON dans la partie : elle n'existe que pour sa
 * partie et change à chaque étape, dans la file de la session. Porte le thème
 * et la bonne proposition : ne jamais l'envoyer telle quelle au client (voir
 * `RankKingGameService.toRoundView`).
 */
export interface RankKingRoundState {
  id: string;
  /** Numéro affiché, à partir de 1 (les manches annulées ne comptent pas). */
  number: number;
  kingId: string;
  themeId: number;
  /** Index des thèmes proposés au vote, dans l'ordre mélangé montré aux joueurs. */
  optionIds: number[];
  correctIndex: number;
  phase: RankKingPhase;
  ranking: IRankKingRankedPlayer[] | null;
  /** playerId → proposition choisie. */
  votes: Record<string, number>;
  voteEndsAt: number | null;
  cancelled: boolean;
  /** Gains de la manche, renseignés à la révélation. */
  gains: Record<string, number>;
  correctPlayerIds: string[];
  /** Joueurs présents au début de la manche (pour nommer les partis). */
  participantIds: string[];
}

// Une partie Rank King par session. Table `rank_king_game`.
@Entity()
export class RankKingGame {
  @PrimaryColumn()
  id: string; // UUID

  @Column()
  sessionId: string;

  /** Choix de l'hôte ; `null` = automatique (voir `defaultRoundCount`). */
  @Column({ type: 'integer', nullable: true })
  roundsSetting: number | null;

  /** Chrono du vote en secondes ; `null` = sans chrono (défaut). */
  @Column({ type: 'integer', nullable: true })
  voteSeconds: number | null;

  /** Nombre de manches de la partie, figé au lancement ; 0 avant. */
  @Column({ default: 0 })
  totalRounds: number;

  /** Manches jouées jusqu'à la révélation (hors annulées). */
  @Column({ default: 0 })
  completedRounds: number;

  @Column('simple-json')
  usedThemeIds: number[];

  /** Un id par manche lancée : sert à la rotation du Roi. */
  @Column('simple-json')
  kingHistory: string[];

  @Column('simple-json')
  scores: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  round: RankKingRoundState | null;
}

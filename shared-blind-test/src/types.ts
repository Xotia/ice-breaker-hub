// Types partagés entre le frontend et le backend de Blind Test.
// `IPlayer` et `ISession` sont redéclarés ici (pas d'import croisé entre
// packages `shared-*`), comme dans les autres jeux.
//
// Aucune musique ni aucun titre ne circule : l'animateur lance l'extrait depuis
// son propre lecteur. Rien n'est secret dans l'état d'une partie.

export interface IPlayer {
  id: string;
  pseudo: string;
  avatar: string;
  sessionId: string;
  socketId?: string | null;
  isHost: boolean;
}

export interface ISession {
  id: string;
  createdAt: string;
  hostPlayerId: string | null;
}

/** Un extrait = une manche. */
export enum BlindTestPhase {
  /** Extrait lancé, les buzzers ne sont pas encore ouverts. */
  CLOSED = 'CLOSED',
  /** Les buzzers sont ouverts : le premier buzz reçu gagne. */
  OPEN = 'OPEN',
  /** Un joueur a buzzé ; l'animateur juge sa réponse. */
  BUZZED = 'BUZZED',
  /** Extrait terminé (bonne réponse, passé, ou tous les joueurs bloqués). */
  ENDED = 'ENDED',
}

/** Comment un extrait s'est terminé. */
export enum ExtractOutcome {
  /** Bonne réponse : +1 pour `winnerId`. */
  CORRECT = 'CORRECT',
  /** Passé par l'animateur : aucun point. */
  SKIPPED = 'SKIPPED',
  /** Tous les joueurs sont bloqués (ou partis) : aucun point. */
  ALL_BLOCKED = 'ALL_BLOCKED',
}

export interface IBlindTestExtract {
  /** Numéro de l'extrait, à partir de 1. Joint à chaque buzz et à chaque décision. */
  number: number;
  phase: BlindTestPhase;
  /** Joueur qui a la main (phase BUZZED), sinon `null`. */
  buzzedBy: string | null;
  /** Joueurs bloqués pour cet extrait (mauvaise réponse). */
  blocked: string[];
  outcome: ExtractOutcome | null;
  /** Gagnant du point (outcome CORRECT). */
  winnerId: string | null;
}

export interface IBlindTestScore {
  playerId: string;
  points: number;
  /** Rang avec égalités : 1, 1, 3. */
  rank: number;
}

/**
 * État complet de la partie, envoyé à tous à chaque changement et à qui
 * (re)joint. `scores` ne contient que les joueurs : l'animateur n'y est pas.
 */
export interface IBlindTestState {
  animatorId: string | null;
  /** Vrai dès que le premier extrait est lancé. */
  started: boolean;
  extract: IBlindTestExtract | null;
  scores: IBlindTestScore[];
}

/** Payload de `GAME_ENDED`. */
export interface IBlindTestGameEnded {
  scores: IBlindTestScore[];
  /** Joueurs restants (animateur exclu), plus les joueurs partis qui ont des points. */
  players: IPlayer[];
}

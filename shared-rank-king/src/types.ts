// Types partagés entre le frontend et le backend de Rank King.
// `IPlayer` et `ISession` sont redéclarés ici (pas d'import croisé entre
// packages `shared-*`), comme dans les autres jeux.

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

/** Durées du vote que l'hôte peut choisir (secondes) ; `null` = sans chrono. */
export const RANK_KING_CHRONO_SECONDS = [30, 45, 60, 90, 120] as const;

export enum RankKingPhase {
  LOBBY = 'LOBBY',
  /** Le Roi classe les autres joueurs selon son thème secret. */
  RANKING = 'RANKING',
  /** Le classement est montré sans le thème ; les autres votent pour le thème. */
  VOTE = 'VOTE',
  /** Thème révélé, points attribués. */
  REVEAL = 'REVEAL',
}

/** Joueur classé par le Roi (pseudo et avatar figés au moment du classement). */
export interface IRankKingRankedPlayer {
  playerId: string;
  pseudo: string;
  avatar: string;
}

/**
 * Manche telle que le client la voit. Ne contient JAMAIS le thème ni l'indice
 * de la bonne proposition : le thème n'est envoyé qu'au Roi (`YOUR_THEME`),
 * puis à tous à la révélation (`ROUND_ENDED`).
 */
export interface IRankKingRoundView {
  id: string;
  /** Numéro de la manche, à partir de 1. */
  roundNumber: number;
  totalRounds: number;
  kingId: string;
  phase: RankKingPhase;
  /** `null` tant que le Roi n'a pas validé son classement. */
  ranking: IRankKingRankedPlayer[] | null;
  /** Les 4 propositions, dans un ordre mélangé ; `null` avant le vote. */
  options: string[] | null;
  /** Temps restant du vote à l'envoi (ms), `null` hors vote ou sans chrono. */
  voteRemainingMs: number | null;
  hasVoted: string[];
  /** Choix du joueur destinataire (jamais celui des autres). */
  myVote: number | null;
}

export interface IRankKingScore {
  playerId: string;
  points: number;
}

/** Payload de `ROUND_ENDED`. */
export interface IRankKingRoundEnded {
  roundId: string;
  /** Manche annulée (le Roi est parti, ou l'hôte la passe) : pas de points. */
  cancelled: boolean;
  theme: string;
  /** Index de la bonne proposition dans `options`. */
  correctIndex: number;
  options: string[];
  /** Joueurs ayant trouvé le thème. */
  correctPlayerIds: string[];
  /** Points gagnés pendant cette manche, par joueur. */
  gains: IRankKingScore[];
  scores: IRankKingScore[];
  /** Dernière manche jouée : « Manche suivante » devient « Classement final ». */
  isLast: boolean;
  /** Le chrono s'est écoulé (envoi en direct seulement) : son de fin. */
  timeUp?: boolean;
  /** Pseudos des joueurs partis nommés dans la manche (Roi parti, classés partis). */
  departedPlayers: IPlayer[];
}

/** Payload de `GAME_ENDED`. */
export interface IRankKingGameEnded {
  scores: IRankKingScore[];
  /** Joueurs restants, plus les joueurs partis qui ont des points. */
  players: IPlayer[];
}

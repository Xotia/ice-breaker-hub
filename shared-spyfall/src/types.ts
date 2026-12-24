// Types partagés entre le frontend et le backend Spyfall.
//
// Règle d'or : tous les types spécifiques au jeu sont préfixés `Spyfall` / `ISpyfall`
// pour éviter les collisions avec les futurs jeux lors de l'intégration plateforme.
// `IPlayer` et `ISession` restent communs à tous les jeux.

// ---------------------------------------------------------------------------
// Types communs (partagés entre tous les jeux de la plateforme)
// ---------------------------------------------------------------------------

export interface IPlayer {
  id: string;
  pseudo: string;
  avatar: string;
  sessionId: string;
  socketId?: string | null;
  isHost: boolean;
}

export interface ISession {
  id: string; // 8 chars ex: "A3BF92C1"
  createdAt: string;
  hostPlayerId: string | null; // null si l'hôte s'est déconnecté sans remplaçant
  // NB: aucune colonne de config spécifique Spyfall ici — Session est partagée.
}

// ---------------------------------------------------------------------------
// Machine à états d'une manche Spyfall
// ---------------------------------------------------------------------------

export enum SpyfallPhase {
  LOBBY = 'LOBBY',
  ROLE_REVEAL = 'ROLE_REVEAL',
  DISCUSSION = 'DISCUSSION',
  VOTE = 'VOTE',
  BONUS_GUESS = 'BONUS_GUESS',
  ROUND_RESULTS = 'ROUND_RESULTS',
}

// ---------------------------------------------------------------------------
// Types spécifiques Spyfall
// ---------------------------------------------------------------------------

/** Durées de chrono proposées à l'hôte, en minutes ; `null` : sans chrono. */
export const SPYFALL_CHRONO_MINUTES: readonly number[] = [3, 5, 8, 10];

/**
 * Règle d'accusation : `until-found`, un innocent désigné est éliminé et la
 * manche continue ; `single`, le premier vote termine la manche.
 */
export type SpyfallRule = 'until-found' | 'single';

export const SPYFALL_RULES: readonly SpyfallRule[] = ['until-found', 'single'];

/** Réglage de la partie, fait par l'hôte en salle d'attente. */
export interface ISpyfallConfig {
  discussionMinutes: number | null;
  rule: SpyfallRule;
}

/** État global d'une partie (une par session). */
export interface ISpyfallGame {
  id: string;
  sessionId: string;
  currentRoundNumber: number;
  status: SpyfallPhase;
}

/**
 * Une manche. Envoyée au client, `location` est `null` tant que la manche n'est
 * pas révélée (fin de manche) afin de ne rien divulguer pendant la partie.
 */
export interface ISpyfallRound {
  id: string;
  gameId: string;
  roundNumber: number;
  phase: SpyfallPhase;
  location: string | null; // null tant que masqué au client
  /** Temps restant du chrono à l'envoi (ms), `null` sans chrono. */
  phaseRemainingMs: number | null;
  guessedLocation: string | null;
  accusedPlayerId: string | null;
  /**
   * Vrai si la manche a été annulée, sans points, parce que l'imposteur a
   * quitté la partie avant la fin du vote.
   */
  cancelled: boolean;
  /** Règle de la manche, figée à son lancement. */
  rule: SpyfallRule;
  /** Innocents déjà éliminés (règle `until-found`). */
  eliminatedIds: string[];
  /** Annonce du dernier vote quand la discussion a repris, sinon `null`. */
  notice: string | null;
}

/**
 * Rôle personnel d'un joueur pour une manche.
 * Filtré par le serveur pour chaque joueur : l'imposteur ne reçoit ni `location`
 * ni `activity`.
 */
export interface ISpyfallRole {
  playerId: string;
  isImposter: boolean;
  activity: string | null; // null si imposteur
  location: string | null; // null si imposteur
}

/** Vote d'un joueur pour une manche. */
export interface ISpyfallVote {
  voterId: string;
  votedPlayerId: string;
}

/** Score cumulé d'un joueur sur la session. */
export interface ISpyfallScore {
  playerId: string;
  points: number;
}

/** Lieu du seed statique, avec ses activités possibles. */
export interface ISpyfallLocation {
  name: string;
  activities: string[];
}

/** Classement final (payload `game-ended`). */
export interface ISpyfallGameEnded {
  scores: ISpyfallScore[];
  /** Joueurs restants, plus les joueurs partis qui ont des points. */
  players: IPlayer[];
}

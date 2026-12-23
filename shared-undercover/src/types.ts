// Types partagés entre le frontend et le backend Undercover.
//
// Règle d'or : tous les types spécifiques au jeu sont préfixés `Undercover` /
// `IUndercover` pour éviter les collisions avec les autres jeux lors de
// l'intégration plateforme.
// `IPlayer` et `ISession` restent communs à tous les jeux (redéclarés ici,
// pas d'import croisé entre packages `shared-*`).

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
  // NB: aucune colonne de config spécifique Undercover ici — Session est partagée.
}

// ---------------------------------------------------------------------------
// Machine à états d'une manche Undercover
// ---------------------------------------------------------------------------

export enum UndercoverPhase {
  LOBBY = 'LOBBY',
  ROLE_REVEAL = 'ROLE_REVEAL',
  DESCRIPTION = 'DESCRIPTION',
  VOTE = 'VOTE',
  MRWHITE_GUESS = 'MRWHITE_GUESS',
  ROUND_RESULTS = 'ROUND_RESULTS',
}

export type UndercoverRoleName = 'CIVILIAN' | 'UNDERCOVER' | 'MRWHITE';

export type UndercoverWinner = 'CIVILIANS' | 'INFILTRATORS';

// ---------------------------------------------------------------------------
// Types spécifiques Undercover
// ---------------------------------------------------------------------------

/** État global d'une partie (une par session). */
export interface IUndercoverGame {
  id: string;
  sessionId: string;
  currentRoundNumber: number;
  status: UndercoverPhase;
  undercoverCount: number;
  mrWhiteEnabled: boolean;
}

/**
 * Une manche. Envoyée au client, ne contient JAMAIS `civilianWord` /
 * `undercoverWord` (voir `IUndercoverRole` pour la diffusion filtrée des mots) :
 * ce type ne porte que l'état de progression de la manche, pas les secrets.
 */
export interface IUndercoverRound {
  id: string;
  gameId: string;
  roundNumber: number;
  phase: UndercoverPhase;
  currentTurnNumber: number;
  turnOrder: string[]; // playerId[], fixé pour toute la manche
  /** Proposition de Mr. White dans cette manche ; `null` s'il n'a pas deviné. */
  mrWhiteGuess: IUndercoverMrWhiteGuess | null;
}

/** Mot proposé par Mr. White éliminé, et le verdict. Jamais le mot des civils. */
export interface IUndercoverMrWhiteGuess {
  guessedWord: string;
  correct: boolean;
}

/**
 * Rôle personnel d'un joueur pour une manche (payload filtré, par joueur).
 * `word` est toujours `null` pour MRWHITE ; pour les autres rôles, `null`
 * uniquement tant que non révélé à ce destinataire.
 */
export interface IUndercoverRole {
  playerId: string;
  role: UndercoverRoleName;
  word: string | null;
  eliminated: boolean;
}

/** Vote d'un joueur pour un tour donné. */
export interface IUndercoverVote {
  voterId: string;
  votedPlayerId: string;
}

/** Score cumulé d'un joueur sur la session. */
export interface IUndercoverScore {
  playerId: string;
  points: number;
}

/** Payload de `GAME_ENDED` : classement final de la session. */
export interface IUndercoverGameEnded {
  scores: IUndercoverScore[];
  /** Joueurs restants, plus les joueurs partis qui ont des points. */
  players: IPlayer[];
}

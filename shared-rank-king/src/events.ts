// Événements WebSocket Rank King (namespace `/rank-king`).
//
// Les noms communs (join-session, game-state-sync, player-joined, player-left,
// players-updated, leave-game, end-game, game-ended, host-changed, error)
// reprennent ceux d'Undercover et de Spyfall (décision 0002).

export enum RankKingEvents {
  // --- Communs à tous les jeux en réseau ---
  /** C→S : rejoint la room — `{ playerId, sessionId }` */
  JOIN_SESSION = 'join-session',
  /** S→C : état initial — `{ session, players, isHost }` */
  GAME_STATE_SYNC = 'game-state-sync',
  /** S→C : nouveau joueur — `{ player, players }` */
  PLAYER_JOINED = 'player-joined',
  /** S→C : un joueur a quitté définitivement — `{ playerId }` */
  PLAYER_LEFT = 'player-left',
  /** S→C : liste des joueurs mise à jour (coupure, retour, passation) — `{ players }` */
  PLAYERS_UPDATED = 'players-updated',
  /** C→S : quitte définitivement — `{ sessionId }`, acquitté par `{ ok }` */
  LEAVE_GAME = 'leave-game',
  /** C→S (hôte) : met fin à la partie pour tous — `{ sessionId }` */
  END_GAME = 'end-game',
  /** S→C : partie terminée — `IRankKingGameEnded`. Aussi émis, ciblé, à qui revient sur une partie finie. */
  GAME_ENDED = 'game-ended',
  /** S→C : un autre joueur devient hôte — `{ hostPlayerId }` */
  HOST_CHANGED = 'host-changed',
  /** S→C : erreur — `{ message }` */
  ERROR = 'error',

  // --- Config (lobby) ---
  /** C→S (hôte) : nombre de manches (`null` = automatique) ou chrono du vote (`null` = sans) — `{ sessionId, roundsSetting?, voteSeconds? }` */
  SET_CONFIG = 'set-config',
  /** S→C : `{ roundsSetting, voteSeconds }` */
  CONFIG_UPDATED = 'config-updated',

  // --- Cycle d'une manche ---
  /** C→S (hôte) : lance la partie — `{ sessionId }` */
  START_GAME = 'start-game',
  /** C→S (hôte) : manche suivante, ou classement final après la dernière — `{ sessionId }` */
  NEXT_ROUND = 'next-round',
  /**
   * S→C : nouvelle manche, ou resynchronisation ciblée d'un client qui rejoint
   * en cours de manche — `{ round: IRankKingRoundView, players }`. Ne porte
   * jamais le thème.
   */
  ROUND_STARTED = 'round-started',
  /** S→C (ciblé, Roi seul) : le thème secret — `{ roundId, theme }` */
  YOUR_THEME = 'your-theme',
  /** C→S (Roi) : classement des autres joueurs, du premier au dernier — `{ roundId, ranking: string[] }` */
  SUBMIT_RANKING = 'submit-ranking',
  /** S→C : changement de phase — `{ phase, ranking, options, voteRemainingMs }` */
  PHASE_CHANGED = 'phase-changed',
  /** C→S (hôte) : annule la manche en cours, sans points — `{ sessionId }` */
  SKIP_ROUND = 'skip-round',

  // --- Vote sur le thème ---
  /** C→S : choix d'une proposition — `{ roundId, optionIndex }` */
  CAST_VOTE = 'cast-vote',
  /** C→S (hôte) : clôt le vote sans attendre les absents — `{ roundId }` */
  CLOSE_VOTE = 'close-vote',
  /** S→C : progression du vote, sans les choix — `{ hasVoted[] }` */
  VOTE_UPDATE = 'vote-update',

  // --- Révélation ---
  /** S→C : fin de manche, thème révélé — `IRankKingRoundEnded` */
  ROUND_ENDED = 'round-ended',
}

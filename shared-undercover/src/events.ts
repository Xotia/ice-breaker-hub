// Événements WebSocket Undercover (namespace `/undercover`).
//
// Regroupe les événements obligatoires communs à tous les jeux (join-session,
// game-state-sync, player-joined, player-left, error) et les événements
// spécifiques Undercover.

export enum UndercoverEvents {
  // --- Obligatoires (communs à tous les jeux) ---
  /** C→S : rejoint la room WebSocket — `{ playerId, sessionId }` */
  JOIN_SESSION = 'join-session',
  /** S→C : sync état initial — `{ session, players, isHost }` */
  GAME_STATE_SYNC = 'game-state-sync',
  /** S→C : nouveau joueur — `{ player, players }` */
  PLAYER_JOINED = 'player-joined',
  /** S→C : joueur déconnecté — `{ playerId }` */
  PLAYER_LEFT = 'player-left',
  /** S→C : erreur — `{ message }` */
  ERROR = 'error',

  // --- Config (lobby) ---
  /** C→S (hôte) : configure la partie — `{ sessionId, undercoverCount, mrWhiteEnabled, onlineMode }` */
  SET_CONFIG = 'set-config',
  /** S→C : diffusion de la config — `{ undercoverCount, mrWhiteEnabled, onlineMode }` */
  CONFIG_UPDATED = 'config-updated',

  // --- Cycle de la manche ---
  /** C→S (hôte) : lance la partie — `{ sessionId }` */
  START_GAME = 'start-game',
  /** C→S (hôte) : relance une manche — `{ sessionId }` */
  NEXT_ROUND = 'next-round',
  /**
   * S→C : nouvelle manche, ou resynchronisation d'une manche active
   * (reconnexion/rechargement, émis ciblé à ce seul client) —
   * `{ round (sans mots), players, eliminatedPlayerIds }`. `eliminatedPlayerIds`
   * porte le statut cumulé d'élimination (jamais l'identité/le mot des autres
   * joueurs, qui restent masqués jusqu'à `ROUND_ENDED`) : vide au lancement
   * d'une manche, potentiellement non-vide lors d'une resynchronisation en
   * cours de manche.
   */
  ROUND_STARTED = 'round-started',
  /** S→C (ciblé) : rôle privé du joueur — `IUndercoverRole` */
  YOUR_ROLE = 'your-role',

  // --- Description ---
  /** C→S : description soumise par le describer courant — `{ roundId, turnNumber, text }` */
  SUBMIT_DESCRIPTION = 'submit-description',
  /** C→S (hôte) : force le passage en VOTE sans attendre toutes les descriptions — `{ roundId }` */
  SKIP_TO_VOTE = 'skip-to-vote',
  /** S→C : description diffusée — `{ playerId, turnNumber, text }` */
  DESCRIPTION_SUBMITTED = 'description-submitted',
  /** S→C : changement de phase — `{ phase, currentTurnNumber }` */
  PHASE_CHANGED = 'phase-changed',

  // --- Vote ---
  /** C→S : vote d'un joueur — `{ roundId, turnNumber, votedPlayerId }` */
  CAST_VOTE = 'cast-vote',
  /** S→C : progression du vote (sans révéler les choix) — `{ votesCount, hasVoted[] }` */
  VOTE_UPDATE = 'vote-update',
  /** S→C : résultat du vote — `{ eliminatedPlayerId, roleOfEliminated, tie }` */
  VOTE_RESOLVED = 'vote-resolved',

  // --- Bonus Mr. White ---
  /** C→S (Mr. White éliminé) : devinette du mot civil — `{ roundId, guessedWord }` */
  MRWHITE_GUESS = 'mrwhite-guess',
  /** S→C : résultat de la devinette — `{ playerId, correct, guessedWord }` */
  MRWHITE_GUESS_RESULT = 'mrwhite-guess-result',

  // --- Fin de manche ---
  /** S→C : fin de manche, tout révélé — `{ round (mots révélés), roles, winner, scores }` */
  ROUND_ENDED = 'round-ended',
}

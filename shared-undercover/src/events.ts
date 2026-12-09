// Événements WebSocket Undercover (namespace `/undercover`).
//
// Regroupe les événements obligatoires communs à tous les jeux (join-session,
// game-state-sync, player-joined, player-left, error) et les événements
// spécifiques Undercover.
//
// Fin de partie et départs : mécanisme commun aux jeux en réseau (décision
// 0002). Le futur contrat Spyfall reprend les MÊMES noms de chaîne :
// `leave-game`, `end-game`, `game-ended`, `host-changed`, `players-updated`,
// et `player-left` (départ définitif).

export enum UndercoverEvents {
  // --- Obligatoires (communs à tous les jeux) ---
  /** C→S : rejoint la room WebSocket — `{ playerId, sessionId }` */
  JOIN_SESSION = 'join-session',
  /** S→C : sync état initial — `{ session, players, isHost }` */
  GAME_STATE_SYNC = 'game-state-sync',
  /** S→C : nouveau joueur — `{ player, players }` */
  PLAYER_JOINED = 'player-joined',
  /**
   * S→C : un joueur a quitté définitivement la partie — `{ playerId }`. Une
   * simple coupure n'émet pas ce signal : voir `PLAYERS_UPDATED`.
   */
  PLAYER_LEFT = 'player-left',
  /** S→C : liste des joueurs mise à jour (coupure ou retour d'un joueur) — `{ players }` */
  PLAYERS_UPDATED = 'players-updated',
  /** C→S : quitte définitivement la partie — `{ sessionId }`, acquitté par `{ ok }` */
  LEAVE_GAME = 'leave-game',
  /** C→S (hôte) : met fin à la partie pour tous, à tout moment — `{ sessionId }` */
  END_GAME = 'end-game',
  /**
   * S→C : partie terminée (fin de l'hôte, ou moins de 3 joueurs restants) —
   * `IUndercoverGameEnded` : `{ scores, players }`. `players` inclut les pseudos
   * des joueurs partis qui ont des points. Aussi émis, ciblé, à un client qui
   * rejoint une partie déjà terminée. Une manche en cours est annulée, sans points.
   */
  GAME_ENDED = 'game-ended',
  /** S→C : un autre joueur devient hôte — `{ hostPlayerId }` */
  HOST_CHANGED = 'host-changed',
  /** S→C : erreur — `{ message }` */
  ERROR = 'error',

  // --- Config (lobby) ---
  /** C→S (hôte) : configure la partie — `{ sessionId, undercoverCount, mrWhiteEnabled }` */
  SET_CONFIG = 'set-config',
  /** S→C : diffusion de la config — `{ undercoverCount, mrWhiteEnabled }` */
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

  // --- Indices (donnés à voix haute) ---
  /** C→S (hôte, éliminé ou non) : passe de DESCRIPTION à VOTE — seul moyen d'avancer la phase — `{ roundId }` */
  SKIP_TO_VOTE = 'skip-to-vote',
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
  /**
   * S→C : fin de manche, tout révélé — `{ round (mots révélés), roles, winner,
   * scores, departedPlayers }`. `departedPlayers` nomme les joueurs partis qui
   * avaient un rôle dans la manche.
   */
  ROUND_ENDED = 'round-ended',
}

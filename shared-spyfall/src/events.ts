// Événements WebSocket Spyfall (namespace `/spyfall`).
//
// Regroupe les événements obligatoires communs à tous les jeux (join-session,
// game-state-sync, player-joined, player-left, error) et les événements
// spécifiques Spyfall (voir §Étape 5 du PLAN_DEV_SPYFALL.md).
//
// Fin de partie et départs : mécanisme commun aux jeux en réseau (décision
// 0002), mêmes noms de chaîne qu'Undercover : `leave-game`, `end-game`,
// `game-ended`, `host-changed`, `players-updated`, et `player-left` (départ
// définitif).

export enum SpyfallEvents {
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
   * S→C : partie terminée (fin de l'hôte, ou moins de 3 joueurs restants une
   * fois une manche lancée) — `ISpyfallGameEnded`. Aussi émis, ciblé, à un
   * client qui rejoint une partie déjà terminée. Une manche en cours est
   * annulée, sans points.
   */
  GAME_ENDED = 'game-ended',
  /** S→C : un autre joueur devient hôte — `{ hostPlayerId }` */
  HOST_CHANGED = 'host-changed',
  /** S→C : erreur — `{ message }` */
  ERROR = 'error',

  // --- Spécifiques Spyfall ---
  /** C→S (hôte) : lance la partie — `{ sessionId }` */
  START_GAME = 'start-game',
  /** S→C : nouvelle manche — `{ round (sans location), players }` */
  ROUND_STARTED = 'round-started',
  /** S→C (ciblé) : rôle privé du joueur — `ISpyfallRole` */
  YOUR_ROLE = 'your-role',
  /** C→S (hôte) : démarre la discussion — `{ roundId }` */
  START_DISCUSSION = 'start-discussion',
  /** C→S (hôte, salle d'attente) : un réglage à la fois — `Partial<ISpyfallConfig>` */
  SET_CONFIG = 'set-config',
  /** S→C : réglage courant, aussi envoyé à qui rejoint — `ISpyfallConfig` */
  CONFIG_UPDATED = 'config-updated',
  /**
   * S→C : changement de phase — `{ phase, phaseRemainingMs, timeUp? }`. Quand la discussion
   * reprend après un vote, aussi `{ notice, eliminatedIds }`.
   */
  PHASE_CHANGED = 'phase-changed',
  /** C→S (hôte) : arrête la discussion et ouvre le vote — `{ roundId }` */
  START_VOTE = 'start-vote',
  /** S→C : fin du chrono → passage auto au vote — `{ roundId }` */
  TIMER_ENDED = 'timer-ended',
  /** C→S : vote d'un joueur — `{ roundId, votedPlayerId }` */
  CAST_VOTE = 'cast-vote',
  /** S→C : progression du vote (sans révéler les choix) — `{ votesCount, hasVoted[] }` */
  VOTE_UPDATE = 'vote-update',
  /** C→S (hôte / auto quand tous ont voté) : résout le vote — `{ roundId }` */
  RESOLVE_VOTES = 'resolve-votes',
  /** S→C : résultat du vote — `{ accusedPlayerId, wasImposter, scores }` */
  VOTE_RESOLVED = 'vote-resolved',
  /**
   * C→S (imposteur désigné par le vote) : devinette du lieu —
   * `{ roundId, guessedLocation }`
   */
  BONUS_GUESS = 'bonus-guess',
  /** C→S (hôte) : clôt la manche sans devinette ni point bonus — `{ roundId }` */
  SKIP_GUESS = 'skip-guess',
  /**
   * S→C : fin de manche, tout révélé — `{ round (location révélé), scores,
   * roles, departedPlayers }`. `departedPlayers` : joueurs partis qui avaient un
   * rôle dans la manche (pour afficher leur pseudo).
   */
  ROUND_ENDED = 'round-ended',
  /** C→S (hôte) : relance une manche — `{ sessionId }` */
  NEXT_ROUND = 'next-round',
}

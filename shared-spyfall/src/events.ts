// Événements WebSocket Spyfall (namespace `/spyfall`).
//
// Regroupe les événements obligatoires communs à tous les jeux (join-session,
// game-state-sync, player-joined, player-left, error) et les événements
// spécifiques Spyfall (voir §Étape 5 du PLAN_DEV_SPYFALL.md).

export enum SpyfallEvents {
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

  // --- Spécifiques Spyfall ---
  /** C→S (hôte) : lance la partie — `{ sessionId }` */
  START_GAME = 'start-game',
  /** S→C : nouvelle manche — `{ round (sans location), players }` */
  ROUND_STARTED = 'round-started',
  /** S→C (ciblé) : rôle privé du joueur — `ISpyfallRole` */
  YOUR_ROLE = 'your-role',
  /** C→S (hôte) : démarre la discussion — `{ roundId }` */
  START_DISCUSSION = 'start-discussion',
  /** S→C : changement de phase — `{ phase, phaseEndsAt }` */
  PHASE_CHANGED = 'phase-changed',
  /** S→C : fin des 5 min → passage auto au vote — `{ roundId }` */
  TIMER_ENDED = 'timer-ended',
  /** C→S : vote d'un joueur — `{ roundId, votedPlayerId }` */
  CAST_VOTE = 'cast-vote',
  /** S→C : progression du vote (sans révéler les choix) — `{ votesCount, hasVoted[] }` */
  VOTE_UPDATE = 'vote-update',
  /** C→S (hôte / auto quand tous ont voté) : résout le vote — `{ roundId }` */
  RESOLVE_VOTES = 'resolve-votes',
  /** S→C : résultat du vote — `{ accusedPlayerId, wasImposter, scores }` */
  VOTE_RESOLVED = 'vote-resolved',
  /** C→S (imposteur) : devinette du lieu — `{ roundId, guessedLocation }` */
  BONUS_GUESS = 'bonus-guess',
  /** S→C : fin de manche, tout révélé — `{ round (location révélé), scores, roles }` */
  ROUND_ENDED = 'round-ended',
  /** C→S (hôte) : relance une manche — `{ sessionId }` */
  NEXT_ROUND = 'next-round',
}

// Événements WebSocket Blind Test (namespace `/blind-test`).
//
// Les noms communs (join-session, game-state-sync, player-joined, player-left,
// players-updated, leave-game, end-game, game-ended, host-changed, error)
// reprennent ceux des autres jeux (décision 0002).
//
// Chaque action de jeu porte le numéro de l'extrait : une action d'un extrait
// précédent est ignorée par le serveur.

export enum BlindTestEvents {
  // --- Communs à tous les jeux en réseau ---
  /** C→S : rejoint la room — `{ playerId, sessionId }` */
  JOIN_SESSION = 'join-session',
  /** S→C : état initial — `{ session, players, isHost }` */
  GAME_STATE_SYNC = 'game-state-sync',
  PLAYER_JOINED = 'player-joined',
  /** S→C : un joueur a quitté définitivement — `{ playerId }` */
  PLAYER_LEFT = 'player-left',
  PLAYERS_UPDATED = 'players-updated',
  /** C→S : quitte définitivement — `{ sessionId }`, acquitté par `{ ok }` */
  LEAVE_GAME = 'leave-game',
  /** C→S (hôte ou animateur) : met fin à la partie pour tous. */
  END_GAME = 'end-game',
  /** S→C : partie terminée — `IBlindTestGameEnded`. Aussi émis, ciblé, à qui revient sur une partie finie. */
  GAME_ENDED = 'game-ended',
  HOST_CHANGED = 'host-changed',
  /** S→C : erreur — `{ message }` */
  ERROR = 'error',

  /**
   * S→C : état complet (`IBlindTestState`). Émis à tous à chaque changement,
   * et ciblé à qui rejoint (rechargement, retour après coupure).
   */
  STATE_UPDATED = 'state-updated',

  // --- Animateur ---
  /** C→S (animateur) : lance le premier extrait — `{ sessionId }` */
  START_GAME = 'start-game',
  /** C→S (animateur) : ouvre les buzzers — `{ extractNumber }` */
  OPEN_BUZZERS = 'open-buzzers',
  /** C→S (animateur) : bonne réponse, +1 et extrait terminé — `{ extractNumber }` */
  MARK_CORRECT = 'mark-correct',
  /** C→S (animateur) : mauvaise réponse, le joueur est bloqué — `{ extractNumber }` */
  MARK_WRONG = 'mark-wrong',
  /** C→S (animateur) : termine l'extrait sans point — `{ extractNumber }` */
  SKIP_EXTRACT = 'skip-extract',
  /** C→S (animateur) : extrait suivant — `{ extractNumber }` (le numéro de l'extrait terminé) */
  NEXT_EXTRACT = 'next-extract',
  /** C→S (hôte) : prend le rôle d'animateur quand celui-ci est déconnecté — `{ sessionId }` */
  BECOME_ANIMATOR = 'become-animator',

  // --- Joueurs ---
  /** C→S (joueur) : buzz — `{ extractNumber }`. Un buzz refusé est ignoré sans erreur. */
  BUZZ = 'buzz',
}

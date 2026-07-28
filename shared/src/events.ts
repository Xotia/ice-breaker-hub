export enum GameEvent {
  // Client -> Server
  JOIN_SESSION = "join-session",
  GAME_START = "game-start",
  REVEAL_CARD = "reveal-card",
  BUZZ = "buzz",
  SUBMIT_ANSWER = "submit-answer",
  VALIDATE_ANSWER = "validate-answer",
  UPDATE_CONFIG = "update-config",

  // Server -> Client
  PLAYER_JOINED = "player-joined",
  PLAYER_LEFT = "player-left",
  GAME_STARTED = "game-started",
  GAME_STATE_SYNC = "game-state-sync",
  CARD_REVEALED = "card-revealed",
  TIMER_TICK = "timer-tick",
  TIMER_EXPIRED = "timer-expired",
  PLAYER_BUZZED = "player-buzzed",
  ANSWER_CORRECT = "answer-correct",
  ANSWER_WRONG = "answer-wrong",
  TURN_ENDED = "turn-ended",
  GAME_ENDED = "game-ended",
  CONFIG_UPDATED = "config-updated",
  ERROR = "error",
}

export interface ICard {
  id: number;
  critique: string;
  answer: string;
}

export interface IPlayer {
  id: string;
  pseudo: string;
  avatar: string;
  sessionId: string;
  socketId?: string;
  isHost: boolean;
}

export interface ISession {
  id: string;
  createdAt: string;
  hostPlayerId: string;
  nbCards: number;
}

export interface IGame {
  id: string;
  sessionId: string;
  nbCards: number;
  status: "waiting" | "playing" | "ended";
  startedAt?: string;
  endedAt?: string;
  currentTurnIndex: number;
}

export interface ITurn {
  id: string;
  gameId: string;
  cardId: number;
  card?: ICard;
  order: number;
  revealedAt?: string;
  winnerId?: string;
  status: "pending" | "active" | "ended";
}

export interface IBuzzAttempt {
  id: string;
  turnId: string;
  playerId: string;
  buzzedAt: string;
  answer?: string;
  isCorrect?: boolean;
}

export interface IScore {
  playerId: string;
  pseudo: string;
  avatar: string;
  score: number;
}

export interface IGameState {
  game: IGame;
  turns: ITurn[];
  scores: IScore[];
  players: IPlayer[];
  currentTurn?: ITurn;
  timerSeconds: number;
  buzzedPlayerId?: string;
}

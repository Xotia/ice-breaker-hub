import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GameService } from './game.service';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { getAllowedOrigins } from '../../../common/cors';

const TIMER_SECONDS = 30;
const ANSWER_SECONDS = 15;

/** Un rejet dans un minuteur n'a personne pour le recevoir : il est journalisé. */
const logTimerError = (error: unknown) =>
  console.error('Faux-Culte, minuteur :', error);

interface ActiveTimer {
  interval: NodeJS.Timeout;
  remaining: number;
  turnId: string;
  expectedAnswer: string;
  buzzedPlayerIds: Set<string>;
  activeBuzzId?: string;
  activeBuzzPlayerId?: string;
  answerTimeout?: NodeJS.Timeout;
  answerInterval?: NodeJS.Timeout;
}

@WebSocketGateway({
  namespace: 'fauxculte',
  cors: { origin: getAllowedOrigins() },
})
export class GameGateway implements OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  private activeTimers = new Map<string, ActiveTimer>();

  constructor(
    private readonly gameService: GameService,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
  ) {}

  async handleDisconnect(client: Socket): Promise<void> {
    const player = await this.playerService.clearSocketId(client.id);
    if (player) {
      this.server
        .to(player.sessionId)
        .emit('player-left', { playerId: player.id });
    }
  }

  @SubscribeMessage('join-session')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { playerId: string; sessionId: string },
  ): Promise<void> {
    const { playerId, sessionId } = data;

    const session = await this.sessionService.findOne(sessionId);
    if (!session) {
      client.emit('error', { message: 'Session not found' });
      return;
    }

    await client.join(sessionId);
    await this.playerService.updateSocketId(playerId, client.id);

    // Set host on first join if not set
    if (!session.hostPlayerId) {
      await this.sessionService.setHost(sessionId, playerId);
    }

    const players = await this.playerService.findBySessionId(sessionId);
    const updatedSession = await this.sessionService.findOne(sessionId);
    const isHost = updatedSession?.hostPlayerId === playerId;

    client.emit('game-state-sync', {
      session: updatedSession,
      players,
      isHost,
    });

    this.server.to(sessionId).emit('player-joined', {
      player: { ...players.find((p) => p.id === playerId), isHost },
      players: players.map((p) => ({
        ...p,
        isHost: p.id === updatedSession?.hostPlayerId,
      })),
    });
  }

  @SubscribeMessage('update-config')
  async handleUpdateConfig(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { sessionId: string; playerId: string; nbCards: number },
  ): Promise<void> {
    const session = await this.sessionService.findOne(data.sessionId);
    if (session?.hostPlayerId !== data.playerId) return;

    await this.sessionService.updateConfig(data.sessionId, data.nbCards);
    this.server
      .to(data.sessionId)
      .emit('config-updated', { nbCards: data.nbCards });
  }

  @SubscribeMessage('game-start')
  async handleGameStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string; playerId: string },
  ): Promise<void> {
    const session = await this.sessionService.findOne(data.sessionId);
    if (session?.hostPlayerId !== data.playerId) return;

    const game = await this.gameService.createGame(data.sessionId);
    await this.gameService.startGame(game.id);
    const fullGame = await this.gameService.findOne(game.id);

    this.server.to(data.sessionId).emit('game-started', { game: fullGame });
  }

  @SubscribeMessage('reveal-card')
  async handleRevealCard(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { sessionId: string; playerId: string; gameId: string },
  ): Promise<void> {
    const session = await this.sessionService.findOne(data.sessionId);
    if (session?.hostPlayerId !== data.playerId) return;

    const turn = await this.gameService.getCurrentTurn(data.gameId);
    if (!turn) {
      // All turns done — end game
      await this.gameService.endGame(data.gameId);
      const scores = await this.buildScores(data.gameId, data.sessionId);
      this.server
        .to(data.sessionId)
        .emit('game-ended', { gameId: data.gameId, scores });
      return;
    }

    const revealedTurn = await this.gameService.revealTurn(turn.id);
    this.server
      .to(data.sessionId)
      .emit('card-revealed', { turn: revealedTurn });

    this.startTimer(
      data.sessionId,
      data.gameId,
      turn.id,
      TIMER_SECONDS,
      revealedTurn.card?.answer ?? '',
    );
  }

  @SubscribeMessage('buzz')
  async handleBuzz(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      sessionId: string;
      playerId: string;
      gameId: string;
      turnId: string;
    },
  ): Promise<void> {
    const timer = this.activeTimers.get(data.gameId);
    if (!timer || timer.turnId !== data.turnId) return;

    // Prevent double buzz per turn
    if (timer.buzzedPlayerIds.has(data.playerId)) return;
    // Prevent buzz while another player is answering
    if (timer.activeBuzzId) return;

    timer.buzzedPlayerIds.add(data.playerId);

    // Pause timer
    clearInterval(timer.interval);

    const buzz = await this.gameService.recordBuzz(data.turnId, data.playerId);
    timer.activeBuzzId = buzz.id;
    timer.activeBuzzPlayerId = data.playerId;

    this.server.to(data.sessionId).emit('player-buzzed', {
      playerId: data.playerId,
      buzzId: buzz.id,
      answerSeconds: ANSWER_SECONDS,
    });

    // Answer countdown — tick every second
    let answerRemaining = ANSWER_SECONDS;
    const answerInterval = setInterval(() => {
      answerRemaining--;
      this.server
        .to(data.sessionId)
        .emit('answer-tick', { remaining: answerRemaining });
    }, 1000);
    timer.answerInterval = answerInterval;

    // Expire after ANSWER_SECONDS
    const answerTimeout = setTimeout(() => {
      (async () => {
        clearInterval(answerInterval);
        if (timer.activeBuzzId === buzz.id) {
          timer.activeBuzzId = undefined;
          timer.activeBuzzPlayerId = undefined;
          this.server.to(data.sessionId).emit('answer-wrong', {
            buzzId: buzz.id,
            playerId: data.playerId,
          });
          if (await this.allPlayersBuzzed(data.sessionId, data.gameId)) {
            await this.endTurnEarly(data.sessionId, data.gameId, data.turnId);
          } else {
            this.resumeTimer(data.sessionId, data.gameId, data.turnId);
          }
        }
      })().catch(logTimerError);
    }, ANSWER_SECONDS * 1000);
    timer.answerTimeout = answerTimeout;
  }

  @SubscribeMessage('submit-answer')
  async handleSubmitAnswer(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      sessionId: string;
      playerId: string;
      gameId: string;
      buzzId: string;
      answer: string;
    },
  ): Promise<void> {
    const timer = this.activeTimers.get(data.gameId);
    if (!timer || timer.activeBuzzId !== data.buzzId) return;
    if (timer.activeBuzzPlayerId !== data.playerId) return;

    // Cancel the answer countdown — player submitted in time
    if (timer.answerTimeout) clearTimeout(timer.answerTimeout);
    if (timer.answerInterval) clearInterval(timer.answerInterval);
    timer.answerTimeout = undefined;
    timer.answerInterval = undefined;

    // Auto-validate: compare case-insensitively with expected answer
    const isCorrect =
      data.answer.trim().toLowerCase() ===
      timer.expectedAnswer.trim().toLowerCase();

    await this.gameService.resolveAnswer(data.buzzId, data.answer, isCorrect);

    if (isCorrect) {
      clearInterval(timer.interval);
      this.activeTimers.delete(data.gameId);

      await this.gameService.endTurn(timer.turnId, data.playerId);
      await this.gameService.advanceTurn(data.gameId);

      const scores = await this.buildScores(data.gameId, data.sessionId);
      this.server.to(data.sessionId).emit('answer-correct', {
        buzzId: data.buzzId,
        playerId: data.playerId,
        scores,
      });
      this.server.to(data.sessionId).emit('turn-ended', {
        turnId: timer.turnId,
        winnerId: data.playerId,
        correctAnswer: timer.expectedAnswer,
      });
      await this.checkAndMaybeEndGame(data.sessionId, data.gameId);
    } else {
      timer.activeBuzzId = undefined;
      timer.activeBuzzPlayerId = undefined;

      this.server.to(data.sessionId).emit('answer-wrong', {
        buzzId: data.buzzId,
        playerId: data.playerId,
      });
      if (await this.allPlayersBuzzed(data.sessionId, data.gameId)) {
        await this.endTurnEarly(data.sessionId, data.gameId, timer.turnId);
      } else {
        this.resumeTimer(data.sessionId, data.gameId, timer.turnId);
      }
    }
  }

  private startTimer(
    sessionId: string,
    gameId: string,
    turnId: string,
    startAt: number = TIMER_SECONDS,
    expectedAnswer: string = '',
  ): void {
    const timerState: ActiveTimer = {
      interval: null as unknown as NodeJS.Timeout,
      remaining: startAt,
      turnId,
      expectedAnswer,
      buzzedPlayerIds: new Set(),
    };

    const interval = setInterval(() => {
      (async () => {
        timerState.remaining--;
        this.server
          .to(sessionId)
          .emit('timer-tick', { remaining: timerState.remaining });

        if (timerState.remaining <= 0) {
          clearInterval(interval);
          this.activeTimers.delete(gameId);

          await this.gameService.endTurn(turnId);
          await this.gameService.advanceTurn(gameId);

          this.server.to(sessionId).emit('timer-expired', { turnId });
          this.server.to(sessionId).emit('turn-ended', {
            turnId,
            winnerId: null,
            correctAnswer: timerState.expectedAnswer,
          });
          await this.checkAndMaybeEndGame(sessionId, gameId);
        }
      })().catch(logTimerError);
    }, 1000);

    timerState.interval = interval;
    this.activeTimers.set(gameId, timerState);
  }

  private resumeTimer(sessionId: string, gameId: string, turnId: string): void {
    const timer = this.activeTimers.get(gameId);
    if (!timer) return;

    clearInterval(timer.interval);

    const interval = setInterval(() => {
      (async () => {
        timer.remaining--;
        this.server
          .to(sessionId)
          .emit('timer-tick', { remaining: timer.remaining });

        if (timer.remaining <= 0) {
          clearInterval(interval);
          this.activeTimers.delete(gameId);

          await this.gameService.endTurn(turnId);
          await this.gameService.advanceTurn(gameId);

          this.server.to(sessionId).emit('timer-expired', { turnId });
          this.server.to(sessionId).emit('turn-ended', {
            turnId,
            winnerId: null,
            correctAnswer: timer.expectedAnswer,
          });
          await this.checkAndMaybeEndGame(sessionId, gameId);
        }
      })().catch(logTimerError);
    }, 1000);

    timer.interval = interval;
  }

  private async allPlayersBuzzed(
    sessionId: string,
    gameId: string,
  ): Promise<boolean> {
    const timer = this.activeTimers.get(gameId);
    if (!timer) return false;
    const players = await this.playerService.findBySessionId(sessionId);
    return timer.buzzedPlayerIds.size >= players.length;
  }

  private async endTurnEarly(
    sessionId: string,
    gameId: string,
    turnId: string,
  ): Promise<void> {
    const timer = this.activeTimers.get(gameId);
    if (timer) {
      clearInterval(timer.interval);
      this.activeTimers.delete(gameId);
    }
    await this.gameService.endTurn(turnId);
    await this.gameService.advanceTurn(gameId);
    this.server.to(sessionId).emit('timer-expired', { turnId });
    this.server.to(sessionId).emit('turn-ended', {
      turnId,
      winnerId: null,
      correctAnswer: timer?.expectedAnswer ?? '',
    });
    await this.checkAndMaybeEndGame(sessionId, gameId);
  }

  private async checkAndMaybeEndGame(
    sessionId: string,
    gameId: string,
  ): Promise<void> {
    const nextTurn = await this.gameService.getCurrentTurn(gameId);
    if (!nextTurn) {
      await this.gameService.endGame(gameId);
      const scores = await this.buildScores(gameId, sessionId);
      this.server.to(sessionId).emit('game-ended', { gameId, scores });
    }
  }

  private async buildScores(
    gameId: string,
    sessionId: string,
  ): Promise<
    Array<{ playerId: string; pseudo: string; avatar: string; score: number }>
  > {
    const players = await this.playerService.findBySessionId(sessionId);
    const turns = await this.gameService.getTurnsWithBuzzes(gameId);

    const scoreMap = new Map<string, number>();
    players.forEach((p) => scoreMap.set(p.id, 0));

    turns.forEach((turn) => {
      if (turn.winnerId) {
        scoreMap.set(turn.winnerId, (scoreMap.get(turn.winnerId) ?? 0) + 1);
      }
    });

    return players.map((p) => ({
      playerId: p.id,
      pseudo: p.pseudo,
      avatar: p.avatar,
      score: scoreMap.get(p.id) ?? 0,
    }));
  }
}

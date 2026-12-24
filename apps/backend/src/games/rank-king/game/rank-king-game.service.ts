import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  IRankKingRankedPlayer,
  IRankKingRoundView,
  IRankKingScore,
  RANK_KING_CHRONO_SECONDS,
  RankKingPhase,
} from '@rank-king/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { RANK_KING_THEMES } from '../data/rank-king-themes';
import {
  RankKingGame,
  RankKingRoundState,
} from '../entities/rank-king-game.entity';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  VOTE_OVERRIDE_MS,
} from './rank-king.constants';
import {
  addGains,
  buildOptions,
  defaultRoundCount,
  isValidOptionIndex,
  isVoteComplete,
  pickKing,
  pickTheme,
  scoreRound,
  validateRanking,
} from './rank-king-game.logic';

/** Nombre maximal de manches que l'hôte peut choisir. */
export const MAX_ROUNDS = 10;

/** Suite d'un départ en pleine manche (consommée par la gateway). */
export interface DepartureResult {
  /** La manche active a été annulée (le Roi est parti). */
  cancelled: boolean;
  /** Le vote a perdu un votant : progression à rediffuser. */
  voteChanged: boolean;
}

/**
 * Logique de jeu Rank King côté serveur (hors WebSocket). Les décisions de
 * règles sont dans `rank-king-game.logic.ts` ; ce service gère la persistance.
 * Chaque appel s'exécute dans la file de la session (voir la gateway).
 */
@Injectable()
export class RankKingGameService {
  constructor(
    @InjectRepository(RankKingGame)
    private readonly gameRepository: Repository<RankKingGame>,
    private readonly playerService: PlayerService,
  ) {}

  async getOrCreateGame(sessionId: string): Promise<RankKingGame> {
    const existing = await this.findGame(sessionId);
    if (existing) {
      return existing;
    }
    return this.gameRepository.save(
      this.gameRepository.create({
        id: uuidv4(),
        sessionId,
        roundsSetting: null,
        voteSeconds: null,
        totalRounds: 0,
        completedRounds: 0,
        usedThemeIds: [],
        kingHistory: [],
        scores: {},
        round: null,
      }),
    );
  }

  findGame(sessionId: string): Promise<RankKingGame | null> {
    return this.gameRepository.findOne({ where: { sessionId } });
  }

  /** Vrai dès que la première manche a été lancée. */
  static isStarted(game: RankKingGame | null): boolean {
    return (game?.totalRounds ?? 0) > 0;
  }

  /** Nombre de manches choisi par l'hôte (`null` = automatique), avant le lancement. */
  async updateConfig(
    sessionId: string,
    roundsSetting: number | null,
  ): Promise<RankKingGame> {
    const game = await this.getOrCreateGame(sessionId);
    if (RankKingGameService.isStarted(game)) {
      throw new BadRequestException('La partie est déjà lancée');
    }
    if (
      roundsSetting !== null &&
      !(
        Number.isInteger(roundsSetting) &&
        roundsSetting >= 1 &&
        roundsSetting <= MAX_ROUNDS
      )
    ) {
      throw new BadRequestException(
        `Le nombre de manches doit être entre 1 et ${MAX_ROUNDS}`,
      );
    }
    game.roundsSetting = roundsSetting;
    return this.gameRepository.save(game);
  }

  /** Chrono du vote choisi par l'hôte (`null` = sans), avant le lancement. */
  async updateVoteSeconds(
    sessionId: string,
    voteSeconds: unknown,
  ): Promise<RankKingGame> {
    const game = await this.getOrCreateGame(sessionId);
    if (RankKingGameService.isStarted(game)) {
      throw new BadRequestException('La partie est déjà lancée');
    }
    const choices: readonly unknown[] = RANK_KING_CHRONO_SECONDS;
    if (voteSeconds !== null && !choices.includes(voteSeconds)) {
      throw new BadRequestException(
        `Le chrono du vote doit être de ${RANK_KING_CHRONO_SECONDS.join(', ')} secondes`,
      );
    }
    game.voteSeconds = voteSeconds as number | null;
    return this.gameRepository.save(game);
  }

  /** Nombre de manches prévu : celui de l'hôte, sinon un tour de table (6 au plus). */
  static plannedRounds(game: RankKingGame, playerCount: number): number {
    if (game.totalRounds > 0) {
      return game.totalRounds;
    }
    return game.roundsSetting ?? defaultRoundCount(playerCount);
  }

  /** Lance la manche suivante : Roi, thème jamais tiré, 4 propositions. */
  async startRound(sessionId: string): Promise<RankKingRoundState> {
    const game = await this.getOrCreateGame(sessionId);
    if (game.round && game.round.phase !== RankKingPhase.REVEAL) {
      throw new BadRequestException('Une manche est déjà en cours');
    }
    const players = await this.playerService.findBySessionId(sessionId);
    if (players.length < MIN_PLAYERS) {
      throw new BadRequestException(
        `Il faut au moins ${MIN_PLAYERS} joueurs pour jouer`,
      );
    }
    if (players.length > MAX_PLAYERS) {
      throw new BadRequestException(
        `${MAX_PLAYERS} joueurs au maximum : ${players.length} dans la partie`,
      );
    }
    if (!RankKingGameService.isStarted(game)) {
      game.totalRounds = RankKingGameService.plannedRounds(
        game,
        players.length,
      );
    }
    if (game.completedRounds >= game.totalRounds) {
      throw new BadRequestException('Toutes les manches ont été jouées');
    }

    const playerIds = players.map((p) => p.id);
    const kingId = pickKing(playerIds, game.kingHistory);
    const themeId = pickTheme(RANK_KING_THEMES.length, game.usedThemeIds);
    const { optionIds, correctIndex } = buildOptions(
      themeId,
      RANK_KING_THEMES.length,
    );
    const round: RankKingRoundState = {
      id: uuidv4(),
      number: game.completedRounds + 1,
      kingId,
      themeId,
      optionIds,
      correctIndex,
      phase: RankKingPhase.RANKING,
      ranking: null,
      votes: {},
      voteEndsAt: null,
      cancelled: false,
      gains: {},
      correctPlayerIds: [],
      participantIds: playerIds,
    };
    game.round = round;
    game.usedThemeIds = [...game.usedThemeIds, themeId];
    game.kingHistory = [...game.kingHistory, kingId];
    await this.gameRepository.save(game);
    return round;
  }

  /** Manche en cours ou terminée la plus récente, `null` en salle d'attente. */
  async getRound(sessionId: string): Promise<RankKingRoundState | null> {
    return (await this.findGame(sessionId))?.round ?? null;
  }

  /** Les 4 propositions du vote (texte), dans l'ordre mélangé montré aux joueurs. */
  optionsOf(round: RankKingRoundState): string[] {
    return round.optionIds.map((id) => RANK_KING_THEMES[id]);
  }

  /** Le thème secret de la manche : à n'envoyer qu'au Roi. */
  themeOf(round: RankKingRoundState): string {
    return RANK_KING_THEMES[round.themeId];
  }

  /** Le Roi valide son classement : la manche passe au vote. */
  async submitRanking(
    sessionId: string,
    roundId: string,
    playerId: string,
    submitted: unknown,
  ): Promise<RankKingRoundState> {
    const game = await this.requireRound(sessionId, roundId);
    const round = game.round as RankKingRoundState;
    if (round.phase !== RankKingPhase.RANKING) {
      throw new BadRequestException('Le classement est déjà validé');
    }
    if (round.kingId !== playerId) {
      throw new BadRequestException('Seul le Roi classe les joueurs');
    }
    const players = await this.playerService.findBySessionId(sessionId);
    const others = players.filter((p) => p.id !== round.kingId);
    const ranking = validateRanking(
      others.map((p) => p.id),
      submitted,
    );
    if (!ranking) {
      throw new BadRequestException(
        'Le classement doit contenir chaque autre joueur, une seule fois',
      );
    }
    const byId = new Map(others.map((p) => [p.id, p]));
    round.ranking = ranking.map((id): IRankKingRankedPlayer => {
      const player = byId.get(id)!;
      return { playerId: id, pseudo: player.pseudo, avatar: player.avatar };
    });
    round.phase = RankKingPhase.VOTE;
    round.voteEndsAt = game.voteSeconds
      ? Date.now() + (VOTE_OVERRIDE_MS ?? game.voteSeconds * 1000)
      : null;
    game.round = round;
    await this.gameRepository.save(game);
    return round;
  }

  /** Enregistre (ou change) le vote d'un joueur sur le thème. */
  async castVote(
    sessionId: string,
    roundId: string,
    playerId: string,
    optionIndex: unknown,
  ): Promise<RankKingRoundState> {
    const game = await this.requireRound(sessionId, roundId);
    const round = game.round as RankKingRoundState;
    if (round.phase !== RankKingPhase.VOTE) {
      throw new BadRequestException("Le vote n'est pas ouvert");
    }
    if (round.kingId === playerId) {
      throw new BadRequestException('Le Roi connaît le thème : il ne vote pas');
    }
    if (!isValidOptionIndex(optionIndex)) {
      throw new BadRequestException('Proposition invalide');
    }
    round.votes = { ...round.votes, [playerId]: optionIndex };
    game.round = round;
    await this.gameRepository.save(game);
    return round;
  }

  /** Vrai si tous les votants connectés ont voté. */
  async isVoteComplete(sessionId: string): Promise<boolean> {
    const round = await this.getRound(sessionId);
    if (!round || round.phase !== RankKingPhase.VOTE) {
      return false;
    }
    const players = await this.playerService.findBySessionId(sessionId);
    const expected = players
      .filter((p) => p.id !== round.kingId && p.socketId)
      .map((p) => p.id);
    return isVoteComplete(expected, round.votes);
  }

  /**
   * Clôt le vote : révèle le thème et attribue les points. `null` si la manche
   * n'est plus en vote (déjà résolue, annulée : l'échéance et la fin anticipée
   * peuvent se croiser).
   */
  async resolveVote(
    sessionId: string,
    roundId: string,
  ): Promise<RankKingRoundState | null> {
    const game = await this.findGame(sessionId);
    const round = game?.round;
    if (
      !game ||
      !round ||
      round.id !== roundId ||
      round.phase !== RankKingPhase.VOTE
    ) {
      return null;
    }
    const scoring = scoreRound(
      round.kingId,
      Object.keys(round.votes),
      round.votes,
      round.correctIndex,
    );
    round.phase = RankKingPhase.REVEAL;
    round.voteEndsAt = null;
    round.gains = scoring.gains;
    round.correctPlayerIds = scoring.correctPlayerIds;
    game.scores = addGains(game.scores, scoring.gains);
    game.completedRounds += 1;
    game.round = round;
    await this.gameRepository.save(game);
    return round;
  }

  /** Annule la manche en cours, sans points : elle sera rejouée avec un autre Roi. */
  async cancelRound(sessionId: string): Promise<RankKingRoundState | null> {
    const game = await this.findGame(sessionId);
    const round = game?.round;
    if (!game || !round || round.phase === RankKingPhase.REVEAL) {
      return null;
    }
    round.phase = RankKingPhase.REVEAL;
    round.voteEndsAt = null;
    round.cancelled = true;
    round.gains = {};
    round.correctPlayerIds = [];
    game.round = round;
    await this.gameRepository.save(game);
    return round;
  }

  /** Suite d'un départ (joueur déjà marqué parti) sur la manche active. */
  async handleDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<DepartureResult> {
    const game = await this.findGame(sessionId);
    const round = game?.round;
    if (!game || !round || round.phase === RankKingPhase.REVEAL) {
      return { cancelled: false, voteChanged: false };
    }
    if (round.kingId === playerId) {
      await this.cancelRound(sessionId);
      return { cancelled: true, voteChanged: false };
    }
    if (round.phase === RankKingPhase.VOTE && playerId in round.votes) {
      const { [playerId]: _removed, ...rest } = round.votes;
      void _removed;
      round.votes = rest;
      game.round = round;
      await this.gameRepository.save(game);
      return { cancelled: false, voteChanged: true };
    }
    return { cancelled: false, voteChanged: false };
  }

  /** Scores cumulés, du plus haut au plus bas. */
  async getScores(sessionId: string): Promise<IRankKingScore[]> {
    const game = await this.findGame(sessionId);
    return RankKingGameService.toScores(game?.scores ?? {});
  }

  static toScores(scores: Readonly<Record<string, number>>): IRankKingScore[] {
    return Object.entries(scores)
      .map(([playerId, points]) => ({ playerId, points }))
      .sort((a, b) => b.points - a.points);
  }

  /** Temps restant du vote : le client compte à partir de la réception. */
  static voteRemainingMs(round: RankKingRoundState): number | null {
    return round.voteEndsAt === null
      ? null
      : Math.max(0, round.voteEndsAt - Date.now());
  }

  /**
   * Projection d'une manche pour un joueur. Ne porte jamais le thème ni la
   * bonne proposition : avant la révélation, un non-Roi n'apprend que les 4
   * propositions mélangées.
   */
  toRoundView(
    game: RankKingGame,
    round: RankKingRoundState,
    playerId: string,
  ): IRankKingRoundView {
    return {
      id: round.id,
      roundNumber: round.number,
      totalRounds: game.totalRounds,
      kingId: round.kingId,
      phase: round.phase,
      ranking: round.ranking,
      options:
        round.phase === RankKingPhase.RANKING ? null : this.optionsOf(round),
      voteRemainingMs: RankKingGameService.voteRemainingMs(round),
      hasVoted: Object.keys(round.votes),
      myVote: round.votes[playerId] ?? null,
    };
  }

  private async requireRound(
    sessionId: string,
    roundId: string,
  ): Promise<RankKingGame> {
    const game = await this.findGame(sessionId);
    if (!game?.round || game.round.id !== roundId) {
      throw new BadRequestException('Manche introuvable ou terminée');
    }
    return game;
  }
}

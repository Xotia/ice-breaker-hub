import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  IUndercoverRole,
  IUndercoverScore,
  UndercoverPhase,
  UndercoverWinner,
} from '@undercover/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { UndercoverGame } from '../entities/undercover-game.entity';
import { UndercoverRound } from '../entities/undercover-round.entity';
import { UndercoverRole } from '../entities/undercover-role.entity';
import { UndercoverVote } from '../entities/undercover-vote.entity';
import { UndercoverScore } from '../entities/undercover-score.entity';
import { UNDERCOVER_WORD_PAIRS } from '../data/undercover-word-pairs';
import { MIN_PLAYERS, MRWHITE_GUESS_MAX_LENGTH } from './undercover.constants';
import {
  allVotersHaveVoted,
  assignRoles,
  checkVoteAllowed,
  checkWinner,
  ensureMrWhiteNotFirst,
  isRoundConfigValid,
  pickRandom,
  resolveDeparture,
  resolveMrWhiteGuess,
  shuffle,
  tallyVotes,
} from './undercover-game.logic';

/** Résultat renvoyé par `resolveVotes` (consommé par la gateway). */
export interface VoteResolvedResult {
  eliminatedPlayerId: string | null;
  roleOfEliminated: string | null;
  tie: boolean;
  nextPhase: UndercoverPhase;
  currentTurnNumber: number;
  winner: UndercoverWinner | null;
  scores: IUndercoverScore[];
}

/** Résultat renvoyé par `submitMrWhiteGuess`. */
export interface MrWhiteGuessResult {
  correct: boolean;
  guessedWord: string;
  winner: UndercoverWinner | null;
  nextPhase: UndercoverPhase;
  currentTurnNumber: number;
  scores: IUndercoverScore[];
}

/** Suite d'un départ en pleine manche (consommée par la gateway). */
export interface DepartureResult {
  roundId: string | null;
  /** Phase de la manche après le départ ; `null` sans manche active. */
  phase: UndercoverPhase | null;
  currentTurnNumber: number;
  phaseChanged: boolean;
  winner: UndercoverWinner | null;
}

/** Récapitulatif complet d'une manche (tout révélé), pour l'écran de résultats. */
export interface RoundResult {
  round: UndercoverRound;
  roles: UndercoverRole[];
  winner: UndercoverWinner | null;
  scores: IUndercoverScore[];
}

/**
 * Logique de jeu Undercover côté serveur (hors WebSocket).
 *
 * Les décisions de règles (distribution des rôles, décompte du vote, condition
 * de victoire) sont déléguées aux fonctions pures de `undercover-game.logic.ts` ;
 * ce service gère la persistance.
 */
@Injectable()
export class UndercoverGameService {
  constructor(
    @InjectRepository(UndercoverGame)
    private readonly gameRepository: Repository<UndercoverGame>,
    @InjectRepository(UndercoverRound)
    private readonly roundRepository: Repository<UndercoverRound>,
    @InjectRepository(UndercoverRole)
    private readonly roleRepository: Repository<UndercoverRole>,
    @InjectRepository(UndercoverVote)
    private readonly voteRepository: Repository<UndercoverVote>,
    @InjectRepository(UndercoverScore)
    private readonly scoreRepository: Repository<UndercoverScore>,
    private readonly playerService: PlayerService,
    private readonly sessionService: SessionService,
  ) {}

  /** Crée la partie Undercover d'une session si elle n'existe pas encore. */
  async getOrCreateGame(sessionId: string): Promise<UndercoverGame> {
    const existing = await this.gameRepository.findOne({
      where: { sessionId },
    });
    if (existing) {
      return existing;
    }
    const game = this.gameRepository.create({
      id: uuidv4(),
      sessionId,
      currentRoundNumber: 0,
      status: UndercoverPhase.LOBBY,
      undercoverCount: 1,
      mrWhiteEnabled: false,
    });
    return this.gameRepository.save(game);
  }

  /** Partie Undercover d'une session, `null` si personne n'a encore ouvert le lobby. */
  findGame(sessionId: string): Promise<UndercoverGame | null> {
    return this.gameRepository.findOne({ where: { sessionId } });
  }

  /** Met à jour la config manuelle de l'hôte (lobby uniquement). */
  async updateConfig(
    sessionId: string,
    undercoverCount: number,
    mrWhiteEnabled: boolean,
  ): Promise<UndercoverGame> {
    const game = await this.getOrCreateGame(sessionId);
    await this.gameRepository.update(game.id, {
      undercoverCount,
      mrWhiteEnabled,
    });
    return { ...game, undercoverCount, mrWhiteEnabled };
  }

  /**
   * Démarre une nouvelle manche : tire une paire de mots, mélange l'ordre des
   * tours, distribue les rôles (undercover/mr. white configurés par l'hôte) et
   * crée les `UndercoverRole` correspondants.
   */
  async startRound(gameId: string): Promise<UndercoverRound> {
    const game = await this.gameRepository.findOne({ where: { id: gameId } });
    if (!game) {
      throw new NotFoundException('UndercoverGame not found');
    }

    const players = await this.playerService.findBySessionId(game.sessionId);
    if (players.length < MIN_PLAYERS) {
      throw new BadRequestException(
        `Au moins ${MIN_PLAYERS} joueurs sont requis pour démarrer une manche`,
      );
    }
    if (
      !isRoundConfigValid(
        game.undercoverCount,
        game.mrWhiteEnabled,
        players.length,
      )
    ) {
      throw new BadRequestException(
        'La configuration doit compter au moins 1 infiltré et laisser au moins 2 civils',
      );
    }

    const wordPair = pickRandom(UNDERCOVER_WORD_PAIRS);
    const turnOrder = shuffle(players.map((p) => p.id));
    const { assignments, civilianWord, undercoverWord } = assignRoles(
      turnOrder,
      game.undercoverCount,
      game.mrWhiteEnabled,
      wordPair,
    );
    const mrWhitePlayerId =
      assignments.find((a) => a.role === 'MRWHITE')?.playerId ?? null;
    const orderedTurnOrder = ensureMrWhiteNotFirst(turnOrder, mrWhitePlayerId);

    const roundNumber = game.currentRoundNumber + 1;
    const round = await this.roundRepository.save(
      this.roundRepository.create({
        id: uuidv4(),
        gameId,
        roundNumber,
        phase: UndercoverPhase.ROLE_REVEAL,
        currentTurnNumber: 1,
        turnOrder: orderedTurnOrder,
        civilianWord,
        undercoverWord,
        winner: null,
        mrWhiteGuess: null,
      }),
    );

    await this.roleRepository.save(
      assignments.map((a) =>
        this.roleRepository.create({
          id: uuidv4(),
          roundId: round.id,
          playerId: a.playerId,
          role: a.role,
          word: a.word,
          eliminated: false,
          eliminatedAtTurn: null,
        }),
      ),
    );

    await this.gameRepository.update(gameId, {
      currentRoundNumber: roundNumber,
      status: UndercoverPhase.ROLE_REVEAL,
    });

    return round;
  }

  /**
   * Renvoie le rôle **filtré** d'un joueur : Mr. White ne reçoit jamais de mot
   * (aucune fuite, même dans le payload réseau).
   */
  async getRoleForPlayer(
    roundId: string,
    playerId: string,
  ): Promise<IUndercoverRole> {
    const role = await this.roleRepository.findOne({
      where: { roundId, playerId },
    });
    // Un joueur parti qui revient n'a plus de rôle : il attend la manche suivante.
    if (!role || role.departed) {
      throw new NotFoundException('UndercoverRole not found');
    }
    return {
      playerId: role.playerId,
      role: role.role,
      word: role.role === 'MRWHITE' ? null : role.word,
      eliminated: role.eliminated,
    };
  }

  /** Passe la manche en phase DESCRIPTION. */
  async startDescriptionPhase(roundId: string): Promise<UndercoverRound> {
    const round = await this.getRoundOrThrow(roundId);
    await this.roundRepository.update(roundId, {
      phase: UndercoverPhase.DESCRIPTION,
    });
    await this.gameRepository.update(round.gameId, {
      status: UndercoverPhase.DESCRIPTION,
    });
    return this.getRoundOrThrow(roundId);
  }

  /**
   * Passe la manche de DESCRIPTION à VOTE : les indices se donnent à voix
   * haute, c'est l'hôte (éliminé ou non, vérifié par la gateway) qui clôt le tour.
   */
  async forceVotePhase(roundId: string): Promise<UndercoverRound> {
    const round = await this.getRoundOrThrow(roundId);
    if (round.phase !== UndercoverPhase.DESCRIPTION) {
      throw new BadRequestException("Ce n'est pas la phase de description");
    }
    await this.roundRepository.update(roundId, {
      phase: UndercoverPhase.VOTE,
    });
    await this.gameRepository.update(round.gameId, {
      status: UndercoverPhase.VOTE,
    });
    return this.getRoundOrThrow(roundId);
  }

  /**
   * Enregistre (ou écrase) le vote d'un joueur pour le tour courant. Refusé hors
   * phase VOTE, sur un tour déjà résolu, par un joueur éliminé/parti/sans rôle,
   * ou pour une cible qui n'est pas un autre joueur en jeu (voir `checkVoteAllowed`).
   * L'unicité (manche, tour, votant) est portée par la base : l'écrasement est atomique.
   */
  async castVote(
    roundId: string,
    turnNumber: number,
    voterId: string,
    votedPlayerId: string,
  ): Promise<void> {
    const round = await this.getRoundOrThrow(roundId);
    const game = await this.gameRepository.findOne({
      where: { id: round.gameId },
    });
    if (game) {
      await this.assertNotEnded(game.sessionId);
    }
    if (turnNumber !== round.currentTurnNumber) {
      throw new BadRequestException('Ce tour de vote est terminé');
    }
    const roles = await this.findRoles(roundId);
    const refusal = checkVoteAllowed(
      round.phase,
      roles,
      voterId,
      votedPlayerId,
    );
    if (refusal) {
      throw new BadRequestException(refusal);
    }
    await this.voteRepository
      .createQueryBuilder()
      .insert()
      .into(UndercoverVote)
      .values({ id: uuidv4(), roundId, turnNumber, voterId, votedPlayerId })
      .orUpdate(['votedPlayerId'], ['roundId', 'turnNumber', 'voterId'])
      .execute();
  }

  /**
   * Vrai quand tous les votants attendus ont voté : joueurs de la manche, non
   * éliminés, non partis et connectés (un joueur coupé ne bloque pas le vote).
   */
  async isVoteComplete(
    sessionId: string,
    roundId: string,
    turnNumber: number,
  ): Promise<boolean> {
    const [players, roles, votes] = await Promise.all([
      this.playerService.findBySessionId(sessionId),
      this.findRoles(roundId),
      this.getVotes(roundId, turnNumber),
    ]);
    const alive = new Set(
      roles.filter((r) => !r.eliminated && !r.departed).map((r) => r.playerId),
    );
    const voterIds = players
      .filter((p) => p.socketId && alive.has(p.id))
      .map((p) => p.id);
    return allVotersHaveVoted(voterIds, votes);
  }

  /** Liste les votes enregistrés pour un tour donné (progression sans révéler les choix). */
  getVotes(roundId: string, turnNumber: number): Promise<UndercoverVote[]> {
    return this.voteRepository.find({ where: { roundId, turnNumber } });
  }

  /**
   * Résout le vote d'un tour : décompte, élimination éventuelle, puis
   * détermine la phase suivante selon la machine à états (voir GAME_RULES) :
   * - égalité/pas de majorité → aucune élimination, retour en DESCRIPTION
   *   (`currentTurnNumber += 1`) ;
   * - Mr. White éliminé → phase MRWHITE_GUESS ;
   * - autre élimination → vérifie la condition de victoire : ROUND_RESULTS si
   *   une faction a gagné, sinon retour en DESCRIPTION (`currentTurnNumber += 1`).
   */
  async resolveVotes(
    roundId: string,
    turnNumber: number,
  ): Promise<VoteResolvedResult> {
    const round = await this.getRoundOrThrow(roundId);
    // Une seule résolution par tour : une seconde (course, double clic) ne doit
    // ni doubler les points ni avancer la manche une deuxième fois.
    if (
      round.phase !== UndercoverPhase.VOTE ||
      round.currentTurnNumber !== turnNumber
    ) {
      throw new BadRequestException("Ce vote n'est plus en cours");
    }
    const [roles, votes, game] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.getVotes(roundId, turnNumber),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
    ]);
    if (!game) {
      throw new NotFoundException('UndercoverGame not found');
    }

    const { eliminatedPlayerId } = tallyVotes(votes);

    if (eliminatedPlayerId === null) {
      const nextTurn = round.currentTurnNumber + 1;
      await this.roundRepository.update(roundId, {
        phase: UndercoverPhase.DESCRIPTION,
        currentTurnNumber: nextTurn,
      });
      await this.gameRepository.update(game.id, {
        status: UndercoverPhase.DESCRIPTION,
      });
      return {
        eliminatedPlayerId: null,
        roleOfEliminated: null,
        tie: true,
        nextPhase: UndercoverPhase.DESCRIPTION,
        currentTurnNumber: nextTurn,
        winner: null,
        scores: await this.getScores(game.sessionId),
      };
    }

    const eliminatedRole = roles.find((r) => r.playerId === eliminatedPlayerId);
    if (!eliminatedRole) {
      throw new NotFoundException(
        'UndercoverRole not found for eliminated player',
      );
    }
    await this.roleRepository.update(eliminatedRole.id, {
      eliminated: true,
      eliminatedAtTurn: turnNumber,
    });
    eliminatedRole.eliminated = true;

    if (eliminatedRole.role === 'MRWHITE') {
      await this.roundRepository.update(roundId, {
        phase: UndercoverPhase.MRWHITE_GUESS,
      });
      await this.gameRepository.update(game.id, {
        status: UndercoverPhase.MRWHITE_GUESS,
      });
      return {
        eliminatedPlayerId,
        roleOfEliminated: 'MRWHITE',
        tie: false,
        nextPhase: UndercoverPhase.MRWHITE_GUESS,
        currentTurnNumber: round.currentTurnNumber,
        winner: null,
        scores: await this.getScores(game.sessionId),
      };
    }

    const winner = checkWinner(roles);
    if (winner) {
      await this.finishRound(round, game, winner, roles);
      return {
        eliminatedPlayerId,
        roleOfEliminated: eliminatedRole.role,
        tie: false,
        nextPhase: UndercoverPhase.ROUND_RESULTS,
        currentTurnNumber: round.currentTurnNumber,
        winner,
        scores: await this.getScores(game.sessionId),
      };
    }

    const nextTurn = round.currentTurnNumber + 1;
    await this.roundRepository.update(roundId, {
      phase: UndercoverPhase.DESCRIPTION,
      currentTurnNumber: nextTurn,
    });
    await this.gameRepository.update(game.id, {
      status: UndercoverPhase.DESCRIPTION,
    });
    return {
      eliminatedPlayerId,
      roleOfEliminated: eliminatedRole.role,
      tie: false,
      nextPhase: UndercoverPhase.DESCRIPTION,
      currentTurnNumber: nextTurn,
      winner: null,
      scores: await this.getScores(game.sessionId),
    };
  }

  /**
   * Traite la devinette de Mr. White (uniquement lui, une fois éliminé) :
   * devinette correcte → victoire immédiate des infiltrés ; sinon la victoire
   * est réévaluée normalement (son élimination a changé les effectifs vivants).
   */
  async submitMrWhiteGuess(
    roundId: string,
    playerId: string,
    guess: string,
  ): Promise<MrWhiteGuessResult> {
    const round = await this.getRoundOrThrow(roundId);
    if (round.phase !== UndercoverPhase.MRWHITE_GUESS) {
      throw new BadRequestException("Ce n'est pas le moment de deviner");
    }
    const [roles, game] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
    ]);
    if (!game) {
      throw new NotFoundException('UndercoverGame not found');
    }
    const role = roles.find((r) => r.playerId === playerId);
    if (!role || role.role !== 'MRWHITE' || !role.eliminated) {
      throw new BadRequestException(
        'Seul Mr. White (éliminé) peut soumettre une devinette',
      );
    }

    // Texte libre affiché à tous : borné ici, pas seulement dans le champ.
    const guessedWord = typeof guess === 'string' ? guess.trim() : '';
    if (!guessedWord || guessedWord.length > MRWHITE_GUESS_MAX_LENGTH) {
      throw new BadRequestException(
        `La devinette doit faire de 1 à ${MRWHITE_GUESS_MAX_LENGTH} caractères`,
      );
    }

    const correct = resolveMrWhiteGuess(guessedWord, round.civilianWord);
    // Gardée sur la manche : le message survit à un rechargement.
    await this.roundRepository.update(roundId, {
      mrWhiteGuess: { guessedWord, correct },
    });

    if (correct) {
      const winner: UndercoverWinner = 'INFILTRATORS';
      await this.finishRound(round, game, winner, roles);
      return {
        correct,
        guessedWord,
        winner,
        nextPhase: UndercoverPhase.ROUND_RESULTS,
        currentTurnNumber: round.currentTurnNumber,
        scores: await this.getScores(game.sessionId),
      };
    }

    const winner = checkWinner(roles);
    if (winner) {
      await this.finishRound(round, game, winner, roles);
      return {
        correct,
        guessedWord,
        winner,
        nextPhase: UndercoverPhase.ROUND_RESULTS,
        currentTurnNumber: round.currentTurnNumber,
        scores: await this.getScores(game.sessionId),
      };
    }

    const nextTurn = round.currentTurnNumber + 1;
    await this.roundRepository.update(roundId, {
      phase: UndercoverPhase.DESCRIPTION,
      currentTurnNumber: nextTurn,
    });
    await this.gameRepository.update(game.id, {
      status: UndercoverPhase.DESCRIPTION,
    });
    return {
      correct,
      guessedWord,
      winner: null,
      nextPhase: UndercoverPhase.DESCRIPTION,
      currentTurnNumber: nextTurn,
      scores: await this.getScores(game.sessionId),
    };
  }

  /**
   * Manche active d'une session (celle dont le numéro correspond au compteur du
   * jeu). `null` si aucune partie/manche n'a encore été lancée. Sert à
   * resynchroniser un client qui (re)rejoint en cours de partie.
   */
  async getActiveRound(sessionId: string): Promise<UndercoverRound | null> {
    const game = await this.gameRepository.findOne({ where: { sessionId } });
    if (!game || game.currentRoundNumber === 0) {
      return null;
    }
    return this.roundRepository.findOne({
      where: { gameId: game.id, roundNumber: game.currentRoundNumber },
    });
  }

  /**
   * Applique le départ définitif d'un joueur à la manche active : son départ
   * compte comme une élimination, ses votes et les votes qui le visaient sont
   * supprimés (ces votants revotent), puis la victoire est recalculée. Les règles
   * sont dans `resolveDeparture`. Ne fait rien hors manche en cours.
   */
  async handleDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<DepartureResult> {
    const round = await this.getActiveRound(sessionId);
    const game = await this.findGame(sessionId);
    if (!round || !game) {
      return {
        roundId: null,
        phase: null,
        currentTurnNumber: 0,
        phaseChanged: false,
        winner: null,
      };
    }
    const unchanged: DepartureResult = {
      roundId: round.id,
      phase: round.phase,
      currentTurnNumber: round.currentTurnNumber,
      phaseChanged: false,
      winner: null,
    };

    const roles = await this.roleRepository.find({
      where: { roundId: round.id },
    });
    const outcome = resolveDeparture(round.phase, roles, playerId);
    if (!outcome.hadRole) {
      return unchanged;
    }

    // Parti, même une fois la manche terminée : s'il revient, il ne retrouve
    // ni son rôle ni son mot.
    const leaverRole = roles.find((r) => r.playerId === playerId)!;
    await this.roleRepository.update(leaverRole.id, { departed: true });
    leaverRole.departed = true;
    if (round.phase === UndercoverPhase.ROUND_RESULTS) {
      return unchanged;
    }
    if (outcome.markEliminated) {
      await this.roleRepository.update(leaverRole.id, {
        eliminated: true,
        eliminatedAtTurn: round.currentTurnNumber,
      });
      leaverRole.eliminated = true;
    }
    await this.voteRepository.delete({
      roundId: round.id,
      turnNumber: round.currentTurnNumber,
      voterId: playerId,
    });
    await this.voteRepository.delete({
      roundId: round.id,
      turnNumber: round.currentTurnNumber,
      votedPlayerId: playerId,
    });

    if (outcome.winner) {
      await this.finishRound(round, game, outcome.winner, roles);
      return {
        ...unchanged,
        phase: UndercoverPhase.ROUND_RESULTS,
        phaseChanged: true,
        winner: outcome.winner,
      };
    }
    if (outcome.nextPhase === UndercoverPhase.DESCRIPTION) {
      const nextTurn = round.currentTurnNumber + 1;
      await this.roundRepository.update(round.id, {
        phase: UndercoverPhase.DESCRIPTION,
        currentTurnNumber: nextTurn,
      });
      await this.gameRepository.update(game.id, {
        status: UndercoverPhase.DESCRIPTION,
      });
      return {
        ...unchanged,
        phase: UndercoverPhase.DESCRIPTION,
        currentTurnNumber: nextTurn,
        phaseChanged: true,
      };
    }
    return unchanged;
  }

  /** Rôles bruts (non filtrés) d'une manche — usage interne gateway. */
  findRoles(roundId: string): Promise<UndercoverRole[]> {
    return this.roleRepository.find({ where: { roundId } });
  }

  /** Récapitulatif complet d'une manche révélée (mots, rôles, vainqueur, scores). */
  async getRoundResult(roundId: string): Promise<RoundResult> {
    const round = await this.getRoundOrThrow(roundId);
    const [roles, game] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
    ]);
    if (!game) {
      throw new NotFoundException('UndercoverGame not found');
    }
    return {
      round,
      roles,
      winner: round.winner,
      scores: await this.getScores(game.sessionId),
    };
  }

  /** Scores cumulés de la session, triés par points décroissants. */
  async getScores(sessionId: string): Promise<IUndercoverScore[]> {
    const scores = await this.scoreRepository.find({ where: { sessionId } });
    return scores
      .map((s) => ({ playerId: s.playerId, points: s.points }))
      .sort((a, b) => b.points - a.points);
  }

  /** Upsert du score cumulé d'un joueur pour la session. */
  async addPoints(
    sessionId: string,
    playerId: string,
    n: number,
  ): Promise<void> {
    if (n === 0) {
      return;
    }
    const existing = await this.scoreRepository.findOne({
      where: { sessionId, playerId },
    });
    if (existing) {
      existing.points += n;
      await this.scoreRepository.save(existing);
      return;
    }
    await this.scoreRepository.save(
      this.scoreRepository.create({
        id: uuidv4(),
        sessionId,
        playerId,
        points: n,
      }),
    );
  }

  /**
   * Termine la manche : attribue 1 point à chaque joueur (éliminé ou non) dont
   * le rôle appartient à la faction gagnante — scoring basé sur le rôle, pas
   * sur la survie (même principe que Spyfall).
   */
  private async finishRound(
    round: UndercoverRound,
    game: UndercoverGame,
    winner: UndercoverWinner,
    roles: readonly UndercoverRole[],
  ): Promise<void> {
    await this.assertNotEnded(game.sessionId);
    const winningRoles =
      winner === 'CIVILIANS' ? ['CIVILIAN'] : ['UNDERCOVER', 'MRWHITE'];
    for (const role of roles) {
      if (winningRoles.includes(role.role)) {
        await this.addPoints(game.sessionId, role.playerId, 1);
      }
    }
    await this.roundRepository.update(round.id, {
      phase: UndercoverPhase.ROUND_RESULTS,
      winner,
    });
    await this.gameRepository.update(game.id, {
      status: UndercoverPhase.ROUND_RESULTS,
    });
  }

  /** Refuse toute écriture de jeu (points compris) une fois la partie terminée. */
  private async assertNotEnded(sessionId: string): Promise<void> {
    const session = await this.sessionService.findOne(sessionId);
    if (session?.endedAt) {
      throw new BadRequestException('La partie est terminée');
    }
  }

  private async getRoundOrThrow(roundId: string): Promise<UndercoverRound> {
    const round = await this.roundRepository.findOne({
      where: { id: roundId },
    });
    if (!round) {
      throw new NotFoundException('UndercoverRound not found');
    }
    return round;
  }
}

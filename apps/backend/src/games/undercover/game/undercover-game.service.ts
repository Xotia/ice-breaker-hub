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
import { UndercoverGame } from '../entities/undercover-game.entity';
import { UndercoverRound } from '../entities/undercover-round.entity';
import { UndercoverRole } from '../entities/undercover-role.entity';
import { UndercoverDescription } from '../entities/undercover-description.entity';
import { UndercoverVote } from '../entities/undercover-vote.entity';
import { UndercoverScore } from '../entities/undercover-score.entity';
import { UNDERCOVER_WORD_PAIRS } from '../data/undercover-word-pairs';
import { MIN_PLAYERS } from './undercover.constants';
import {
  assignRoles,
  checkWinner,
  ensureMrWhiteNotFirst,
  getCurrentDescriber,
  pickRandom,
  resolveMrWhiteGuess,
  shuffle,
  tallyVotes,
} from './undercover-game.logic';

/** Résultat renvoyé par `submitDescription` (consommé par la gateway). */
export interface SubmitDescriptionResult {
  turnComplete: boolean;
}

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
    @InjectRepository(UndercoverDescription)
    private readonly descriptionRepository: Repository<UndercoverDescription>,
    @InjectRepository(UndercoverVote)
    private readonly voteRepository: Repository<UndercoverVote>,
    @InjectRepository(UndercoverScore)
    private readonly scoreRepository: Repository<UndercoverScore>,
    private readonly playerService: PlayerService,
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
      // Défaut applicatif d'une partie jamais configurée : mode en ligne
      // (saisie du texte), le comportement historique — distinct du défaut
      // `false` de la colonne, qui ne concerne que les insertions brutes en
      // base ne précisant pas ce champ.
      onlineMode: true,
    });
    return this.gameRepository.save(game);
  }

  /** Met à jour la config manuelle de l'hôte (lobby uniquement). */
  async updateConfig(
    sessionId: string,
    undercoverCount: number,
    mrWhiteEnabled: boolean,
    onlineMode: boolean,
  ): Promise<UndercoverGame> {
    const game = await this.getOrCreateGame(sessionId);
    await this.gameRepository.update(game.id, {
      undercoverCount,
      mrWhiteEnabled,
      onlineMode,
    });
    return { ...game, undercoverCount, mrWhiteEnabled, onlineMode };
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
    const infiltratorCount =
      game.undercoverCount + (game.mrWhiteEnabled ? 1 : 0);
    if (infiltratorCount >= players.length) {
      throw new BadRequestException(
        'La configuration (undercover + Mr. White) doit laisser au moins 1 civil',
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
    if (!role) {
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
   * Enregistre la description du describer courant. Rejette si ce n'est pas
   * son tour. Si c'était le dernier describer du tour, bascule automatiquement
   * la manche en phase VOTE.
   */
  async submitDescription(
    roundId: string,
    playerId: string,
    text: string,
  ): Promise<SubmitDescriptionResult> {
    const round = await this.getRoundOrThrow(roundId);
    if (round.phase !== UndercoverPhase.DESCRIPTION) {
      throw new BadRequestException("Ce n'est pas la phase de description");
    }

    // Défense en profondeur : le frontend masque le champ de saisie en mode
    // hors-ligne, mais un client obsolète/malveillant pourrait quand même
    // émettre l'événement.
    const game = await this.gameRepository.findOne({
      where: { id: round.gameId },
    });
    if (!game) {
      throw new NotFoundException('UndercoverGame not found');
    }
    if (!game.onlineMode) {
      throw new BadRequestException(
        "Cette action n'est disponible qu'en mode en ligne",
      );
    }

    const [roles, descriptions] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.descriptionRepository.find({
        where: { roundId, turnNumber: round.currentTurnNumber },
      }),
    ]);
    const eliminatedIds = new Set(
      roles.filter((r) => r.eliminated).map((r) => r.playerId),
    );
    const describedIds = new Set(descriptions.map((d) => d.playerId));

    const currentDescriber = getCurrentDescriber(
      round.turnOrder,
      eliminatedIds,
      describedIds,
    );
    if (currentDescriber !== playerId) {
      throw new BadRequestException("Ce n'est pas votre tour de décrire");
    }

    await this.descriptionRepository.save(
      this.descriptionRepository.create({
        id: uuidv4(),
        roundId,
        turnNumber: round.currentTurnNumber,
        playerId,
        text,
      }),
    );

    describedIds.add(playerId);
    const nextDescriber = getCurrentDescriber(
      round.turnOrder,
      eliminatedIds,
      describedIds,
    );
    if (nextDescriber === null) {
      await this.roundRepository.update(roundId, {
        phase: UndercoverPhase.VOTE,
      });
      await this.gameRepository.update(round.gameId, {
        status: UndercoverPhase.VOTE,
      });
      return { turnComplete: true };
    }
    return { turnComplete: false };
  }

  /**
   * Force le passage en phase VOTE sans attendre toutes les descriptions —
   * réservé au mode hors-ligne (`onlineMode === false`), où l'hôte pilote le
   * tour à la voix plutôt que via la saisie de texte.
   */
  async forceVotePhase(roundId: string): Promise<UndercoverRound> {
    const round = await this.getRoundOrThrow(roundId);
    if (round.phase !== UndercoverPhase.DESCRIPTION) {
      throw new BadRequestException("Ce n'est pas la phase de description");
    }
    const game = await this.gameRepository.findOne({
      where: { id: round.gameId },
    });
    if (!game) {
      throw new NotFoundException('UndercoverGame not found');
    }
    if (game.onlineMode) {
      throw new BadRequestException(
        "Cette action n'est disponible qu'en mode hors-ligne",
      );
    }

    await this.roundRepository.update(roundId, {
      phase: UndercoverPhase.VOTE,
    });
    await this.gameRepository.update(round.gameId, {
      status: UndercoverPhase.VOTE,
    });
    return this.getRoundOrThrow(roundId);
  }

  /** Enregistre (ou écrase) le vote d'un joueur pour un tour donné. */
  async castVote(
    roundId: string,
    turnNumber: number,
    voterId: string,
    votedPlayerId: string,
  ): Promise<UndercoverVote> {
    const existing = await this.voteRepository.findOne({
      where: { roundId, turnNumber, voterId },
    });
    if (existing) {
      existing.votedPlayerId = votedPlayerId;
      return this.voteRepository.save(existing);
    }
    return this.voteRepository.save(
      this.voteRepository.create({
        id: uuidv4(),
        roundId,
        turnNumber,
        voterId,
        votedPlayerId,
      }),
    );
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

    const correct = resolveMrWhiteGuess(guess, round.civilianWord);

    if (correct) {
      const winner: UndercoverWinner = 'INFILTRATORS';
      await this.finishRound(round, game, winner, roles);
      return {
        correct,
        guessedWord: guess,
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
        guessedWord: guess,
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
      guessedWord: guess,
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

  /** Rôles bruts (non filtrés) d'une manche — usage interne gateway. */
  findRoles(roundId: string): Promise<UndercoverRole[]> {
    return this.roleRepository.find({ where: { roundId } });
  }

  /** Descriptions soumises pour un tour donné — usage interne gateway (resync). */
  findDescriptions(
    roundId: string,
    turnNumber: number,
  ): Promise<UndercoverDescription[]> {
    return this.descriptionRepository.find({ where: { roundId, turnNumber } });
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

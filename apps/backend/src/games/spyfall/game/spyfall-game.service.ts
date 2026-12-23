import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  ISpyfallRole,
  ISpyfallScore,
  SPYFALL_CHRONO_MINUTES,
  SPYFALL_RULES,
  SpyfallPhase,
  type SpyfallRule,
} from '@spyfall/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SpyfallGame } from '../entities/spyfall-game.entity';
import { SpyfallRound } from '../entities/spyfall-round.entity';
import { SpyfallRole } from '../entities/spyfall-role.entity';
import { SpyfallVote } from '../entities/spyfall-vote.entity';
import { SpyfallScore } from '../entities/spyfall-score.entity';
import { SPYFALL_LOCATIONS } from '../data/spyfall-locations';
import { DISCUSSION_OVERRIDE_MS, MIN_PLAYERS } from './spyfall.constants';
import {
  assignRoles,
  departureEffect,
  isImposterAlone,
  isVoteComplete,
  pickUnusedLocation,
  resolveBonusGuess,
  resolveVote,
  type DepartureEffect,
} from './spyfall-game.logic';

// Résultat renvoyé par `resolveVotes` (consommé par la gateway à l'étape 5).
export interface VoteResolvedResult {
  accusedPlayerId: string | null;
  wasImposter: boolean;
  scores: ISpyfallScore[];
  /** Manche revenue en discussion après ce vote, `null` si le vote la conclut. */
  resumed: SpyfallRound | null;
}

// Résultat renvoyé par `submitBonusGuess`.
export interface BonusGuessResult {
  correct: boolean;
  guessedLocation: string;
  actualLocation: string;
  scores: ISpyfallScore[];
}

// Conséquence d'un départ définitif sur la manche active (voir `handleDeparture`).
export interface DepartureResult {
  /** Manche active, `null` si aucune n'est en jeu ou si le partant n'y avait pas de rôle. */
  roundId: string | null;
  effect: DepartureEffect;
  /** Phase de la manche après le départ. */
  phase: SpyfallPhase | null;
}

// Récapitulatif complet d'une manche (tout révélé), pour l'écran de résultats.
export interface RoundResult {
  round: SpyfallRound;
  roles: SpyfallRole[];
  scores: ISpyfallScore[];
}

/**
 * Logique de jeu Spyfall côté serveur (hors WebSocket).
 *
 * Les décisions de règles (distribution des rôles, scoring) sont déléguées aux
 * fonctions pures de `spyfall-game.logic.ts` ; ce service gère la persistance.
 */
@Injectable()
export class SpyfallGameService {
  constructor(
    @InjectRepository(SpyfallGame)
    private readonly gameRepository: Repository<SpyfallGame>,
    @InjectRepository(SpyfallRound)
    private readonly roundRepository: Repository<SpyfallRound>,
    @InjectRepository(SpyfallRole)
    private readonly roleRepository: Repository<SpyfallRole>,
    @InjectRepository(SpyfallVote)
    private readonly voteRepository: Repository<SpyfallVote>,
    @InjectRepository(SpyfallScore)
    private readonly scoreRepository: Repository<SpyfallScore>,
    private readonly playerService: PlayerService,
  ) {}

  /** Partie Spyfall d'une session, `null` si aucune n'a encore été créée. */
  findGame(sessionId: string): Promise<SpyfallGame | null> {
    return this.gameRepository.findOne({ where: { sessionId } });
  }

  /** Crée la partie Spyfall d'une session si elle n'existe pas encore. */
  async getOrCreateGame(sessionId: string): Promise<SpyfallGame> {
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
      status: SpyfallPhase.LOBBY,
    });
    return this.gameRepository.save(game);
  }

  /**
   * Enregistre le chrono choisi (`null` : sans chrono), pour toutes les manches.
   * Refusé hors des durées proposées, ou une fois la première manche lancée.
   */
  async setDiscussionMinutes(
    sessionId: string,
    minutes: unknown,
  ): Promise<number | null> {
    const allowed =
      minutes === null ||
      (typeof minutes === 'number' && SPYFALL_CHRONO_MINUTES.includes(minutes));
    if (!allowed) {
      throw new BadRequestException('Durée de chrono non proposée');
    }
    const game = await this.getOrCreateGame(sessionId);
    if (game.currentRoundNumber > 0) {
      throw new BadRequestException("Le chrono se règle en salle d'attente");
    }
    await this.gameRepository.update(game.id, { discussionMinutes: minutes });
    return minutes;
  }

  /** Enregistre la règle choisie. Refusé une fois la première manche lancée. */
  async setRule(sessionId: string, rule: unknown): Promise<SpyfallRule> {
    if (!SPYFALL_RULES.includes(rule as SpyfallRule)) {
      throw new BadRequestException('Règle non proposée');
    }
    const game = await this.getOrCreateGame(sessionId);
    if (game.currentRoundNumber > 0) {
      throw new BadRequestException("La règle se choisit en salle d'attente");
    }
    await this.gameRepository.update(game.id, { rule: rule as SpyfallRule });
    return rule as SpyfallRule;
  }

  /**
   * Démarre une nouvelle manche : tire un lieu, un imposteur, distribue des
   * activités uniques aux innocents et crée les `SpyfallRole` correspondants.
   */
  async startRound(gameId: string): Promise<SpyfallRound> {
    const game = await this.gameRepository.findOne({ where: { id: gameId } });
    if (!game) {
      throw new NotFoundException('SpyfallGame not found');
    }

    const players = await this.playerService.findBySessionId(game.sessionId);
    if (players.length < MIN_PLAYERS) {
      throw new BadRequestException(
        `Au moins ${MIN_PLAYERS} joueurs sont requis pour démarrer une manche`,
      );
    }

    // Lieux déjà joués dans cette partie, du plus ancien au plus récent.
    const played = await this.roundRepository.find({
      where: { gameId },
      order: { roundNumber: 'ASC' },
    });
    const location = pickUnusedLocation(
      SPYFALL_LOCATIONS,
      played.map((r) => r.location),
    );
    const assignments = assignRoles(
      players.map((p) => p.id),
      location,
    );

    const roundNumber = game.currentRoundNumber + 1;
    const round = await this.roundRepository.save(
      this.roundRepository.create({
        id: uuidv4(),
        gameId,
        roundNumber,
        phase: SpyfallPhase.ROLE_REVEAL,
        location: location.name,
        phaseEndsAt: null,
        guessedLocation: null,
        accusedPlayerId: null,
        cancelled: false,
        rule: game.rule,
        eliminatedIds: null,
        notice: null,
      }),
    );

    await this.roleRepository.save(
      assignments.map((a) =>
        this.roleRepository.create({
          id: uuidv4(),
          roundId: round.id,
          playerId: a.playerId,
          isImposter: a.isImposter,
          activity: a.activity,
        }),
      ),
    );

    await this.gameRepository.update(gameId, {
      currentRoundNumber: roundNumber,
      status: SpyfallPhase.ROLE_REVEAL,
    });

    return round;
  }

  /**
   * Renvoie le rôle **filtré** d'un joueur : l'imposteur ne reçoit jamais le
   * lieu ni l'activité (aucune fuite, même dans le payload réseau).
   */
  async getRoleForPlayer(
    roundId: string,
    playerId: string,
  ): Promise<ISpyfallRole> {
    const role = await this.roleRepository.findOne({
      where: { roundId, playerId },
    });
    if (!role) {
      throw new NotFoundException('SpyfallRole not found');
    }
    const round = await this.roundRepository.findOne({
      where: { id: roundId },
    });
    if (!round) {
      throw new NotFoundException('SpyfallRound not found');
    }

    return {
      playerId: role.playerId,
      isImposter: role.isImposter,
      activity: role.isImposter ? null : role.activity,
      location: role.isImposter ? null : round.location,
    };
  }

  /**
   * Passe la manche en phase DISCUSSION ; fixe l'échéance serveur du chrono s'il
   * y en a un.
   */
  async startDiscussion(roundId: string): Promise<SpyfallRound> {
    const round = await this.getRoundOrThrow(roundId);
    this.assertPhase(round, SpyfallPhase.ROLE_REVEAL);
    const game = await this.gameRepository.findOne({
      where: { id: round.gameId },
    });
    const phaseEndsAt = this.discussionDeadline(game);

    await this.roundRepository.update(roundId, {
      phase: SpyfallPhase.DISCUSSION,
      phaseEndsAt,
    });
    await this.gameRepository.update(round.gameId, {
      status: SpyfallPhase.DISCUSSION,
    });

    return this.getRoundOrThrow(roundId);
  }

  /** Passe la manche en phase VOTE (fin du chrono, ou décision de l'hôte). */
  async startVote(roundId: string): Promise<SpyfallRound> {
    const round = await this.getRoundOrThrow(roundId);
    this.assertPhase(round, SpyfallPhase.DISCUSSION);
    await this.roundRepository.update(roundId, {
      phase: SpyfallPhase.VOTE,
      phaseEndsAt: null,
    });
    await this.gameRepository.update(round.gameId, {
      status: SpyfallPhase.VOTE,
    });
    return this.getRoundOrThrow(roundId);
  }

  /**
   * Enregistre (ou écrase) le vote d'un joueur pour la manche. Votant et accusé
   * doivent avoir un rôle dans la manche et être toujours inscrits ; on ne vote
   * pas pour soi.
   */
  async castVote(
    roundId: string,
    voterId: string,
    votedPlayerId: string,
  ): Promise<SpyfallVote> {
    const round = await this.getRoundOrThrow(roundId);
    this.assertPhase(round, SpyfallPhase.VOTE);
    if (voterId === votedPlayerId) {
      throw new BadRequestException('Impossible de voter pour soi-même');
    }
    const [roles, present] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.presentPlayerIds(roundId),
    ]);
    const inRound = (id: string) =>
      present.has(id) && roles.some((r) => r.playerId === id);
    const eliminated = round.eliminatedIds ?? [];
    if (!inRound(voterId)) {
      throw new BadRequestException('Vous ne participez pas à cette manche');
    }
    if (eliminated.includes(voterId)) {
      throw new BadRequestException('Vous êtes éliminé : vous ne votez plus');
    }
    if (!inRound(votedPlayerId) || eliminated.includes(votedPlayerId)) {
      throw new BadRequestException("Ce joueur n'est plus dans la manche");
    }
    const existing = await this.voteRepository.findOne({
      where: { roundId, voterId },
    });
    if (existing) {
      existing.votedPlayerId = votedPlayerId;
      return this.voteRepository.save(existing);
    }
    return this.voteRepository.save(
      this.voteRepository.create({
        id: uuidv4(),
        roundId,
        voterId,
        votedPlayerId,
      }),
    );
  }

  /** Liste les votes enregistrés pour la manche (progression sans révéler les choix). */
  findVotes(roundId: string): Promise<SpyfallVote[]> {
    return this.voteRepository.find({ where: { roundId } });
  }

  /**
   * Résout le vote : détermine l'accusé (majorité stricte), applique le scoring,
   * puis passe en BONUS_GUESS si l'imposteur est désigné (lui seul a droit à la
   * devinette). Sinon : ROUND_RESULTS, ou, avec la règle `until-found`, retour
   * en discussion tant qu'il reste au moins deux innocents.
   */
  async resolveVotes(roundId: string): Promise<VoteResolvedResult> {
    const round = await this.getRoundOrThrow(roundId);
    // Un vote déjà résolu ne l'est pas deux fois (points doublés).
    this.assertPhase(round, SpyfallPhase.VOTE);
    const [roles, votes, game, present] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.voteRepository.find({ where: { roundId } }),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
      this.presentPlayerIds(roundId),
    ]);
    if (!game) {
      throw new NotFoundException('SpyfallGame not found');
    }

    // Un joueur parti ne marque plus de points ; l'imposteur parti a déjà
    // annulé la manche (voir `handleDeparture`). Un éliminé reste inscrit : il
    // marque comme les autres innocents.
    const resolution = resolveVote(
      votes,
      roles.filter((r) => present.has(r.playerId)),
    );

    let eliminatedIds = round.eliminatedIds ?? null;
    if (round.rule === 'until-found' && !resolution.accusedIsImposter) {
      const accused = resolution.accusedPlayerId;
      if (accused) {
        eliminatedIds = [...(eliminatedIds ?? []), accused];
      }
      if (!isImposterAlone(roles, present, eliminatedIds ?? [])) {
        return {
          accusedPlayerId: accused,
          wasImposter: false,
          scores: await this.getScores(game.sessionId),
          resumed: await this.resumeDiscussion(game, roundId, accused, {
            eliminatedIds,
          }),
        };
      }
    }

    for (const { playerId, delta } of resolution.scoreDeltas) {
      await this.addPoints(game.sessionId, playerId, delta);
    }

    const phase = resolution.accusedIsImposter
      ? SpyfallPhase.BONUS_GUESS
      : SpyfallPhase.ROUND_RESULTS;
    await this.roundRepository.update(roundId, {
      accusedPlayerId: resolution.accusedPlayerId,
      phase,
      eliminatedIds,
    });
    await this.gameRepository.update(game.id, { status: phase });

    return {
      accusedPlayerId: resolution.accusedPlayerId,
      wasImposter: resolution.accusedIsImposter,
      scores: await this.getScores(game.sessionId),
      resumed: null,
    };
  }

  /**
   * Traite la devinette bonus de l'imposteur : +1 par imposteur si correct,
   * puis passe la manche en ROUND_RESULTS.
   */
  async submitBonusGuess(
    roundId: string,
    guessedLocation: string,
  ): Promise<BonusGuessResult> {
    const round = await this.getRoundOrThrow(roundId);
    this.assertPhase(round, SpyfallPhase.BONUS_GUESS);
    const [roles, game] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
    ]);
    if (!game) {
      throw new NotFoundException('SpyfallGame not found');
    }

    const { correct, scoreDeltas } = resolveBonusGuess(
      guessedLocation,
      round.location,
      roles,
    );
    for (const { playerId, delta } of scoreDeltas) {
      await this.addPoints(game.sessionId, playerId, delta);
    }

    await this.roundRepository.update(roundId, {
      guessedLocation,
      phase: SpyfallPhase.ROUND_RESULTS,
    });
    await this.gameRepository.update(game.id, {
      status: SpyfallPhase.ROUND_RESULTS,
    });

    return {
      correct,
      guessedLocation,
      actualLocation: round.location,
      scores: await this.getScores(game.sessionId),
    };
  }

  /**
   * Manche active d'une session (celle dont le numéro correspond au compteur du
   * jeu). `null` si aucune partie/manche n'a encore été lancée. Sert à resynchroniser
   * un client qui (re)rejoint en cours de partie et à gérer les déconnexions.
   */
  async getActiveRound(sessionId: string): Promise<SpyfallRound | null> {
    const game = await this.gameRepository.findOne({ where: { sessionId } });
    if (!game || game.currentRoundNumber === 0) {
      return null;
    }
    return this.roundRepository.findOne({
      where: { gameId: game.id, roundNumber: game.currentRoundNumber },
    });
  }

  /** Rôles bruts (non filtrés) d'une manche — usage interne gateway. */
  findRoles(roundId: string): Promise<SpyfallRole[]> {
    return this.roleRepository.find({ where: { roundId } });
  }

  /**
   * Termine la phase bonus sans devinette (hôte, ou imposteur parti) : passe en
   * ROUND_RESULTS sans attribuer de point bonus.
   */
  async skipBonusGuess(roundId: string): Promise<void> {
    const round = await this.getRoundOrThrow(roundId);
    this.assertPhase(round, SpyfallPhase.BONUS_GUESS);
    await this.roundRepository.update(roundId, {
      phase: SpyfallPhase.ROUND_RESULTS,
    });
    await this.gameRepository.update(round.gameId, {
      status: SpyfallPhase.ROUND_RESULTS,
    });
  }

  /**
   * Vrai si le vote n'attend plus personne : chaque joueur qui a un rôle dans la
   * manche, non éliminé, toujours inscrit et connecté, a voté.
   */
  async isVoteComplete(sessionId: string, roundId: string): Promise<boolean> {
    const [round, roles, votes, players] = await Promise.all([
      this.getRoundOrThrow(roundId),
      this.roleRepository.find({ where: { roundId } }),
      this.voteRepository.find({ where: { roundId } }),
      this.playerService.findBySessionId(sessionId),
    ]);
    const eliminated = round.eliminatedIds ?? [];
    const roleHolders = new Set(roles.map((r) => r.playerId));
    const expected = players
      .filter(
        (p) =>
          p.socketId && roleHolders.has(p.id) && !eliminated.includes(p.id),
      )
      .map((p) => p.id);
    return isVoteComplete(
      votes.map((v) => v.voterId),
      expected,
    );
  }

  /**
   * Applique le départ définitif d'un joueur à la manche active : ses votes,
   * émis ou reçus, sont retirés (ceux qui l'avaient désigné revotent). Si c'était
   * l'imposteur, la manche est annulée sans points avant la fin du vote, ou close
   * sans point bonus pendant sa devinette. Avec la règle `until-found`, le départ
   * d'un innocent peut donner la manche à l'imposteur.
   */
  async handleDeparture(
    sessionId: string,
    playerId: string,
  ): Promise<DepartureResult> {
    const none: DepartureResult = {
      roundId: null,
      effect: 'none',
      phase: null,
    };
    const round = await this.getActiveRound(sessionId);
    if (!round || round.phase === SpyfallPhase.ROUND_RESULTS) {
      return none;
    }
    const role = await this.roleRepository.findOne({
      where: { roundId: round.id, playerId },
    });
    if (!role) {
      return none; // arrivé en cours de manche : rien à retirer
    }

    await this.voteRepository.delete({ roundId: round.id, voterId: playerId });
    await this.voteRepository.delete({
      roundId: round.id,
      votedPlayerId: playerId,
    });

    const effect = departureEffect(round.phase, role.isImposter);
    if (effect === 'cancel-round') {
      await this.roundRepository.update(round.id, {
        phase: SpyfallPhase.ROUND_RESULTS,
        phaseEndsAt: null,
        cancelled: true,
      });
      await this.gameRepository.update(round.gameId, {
        status: SpyfallPhase.ROUND_RESULTS,
      });
      return { roundId: round.id, effect, phase: SpyfallPhase.ROUND_RESULTS };
    }
    if (effect === 'skip-bonus') {
      await this.skipBonusGuess(round.id);
      return { roundId: round.id, effect, phase: SpyfallPhase.ROUND_RESULTS };
    }
    if (await this.endIfImposterAlone(round)) {
      return {
        roundId: round.id,
        effect: 'imposter-wins',
        phase: SpyfallPhase.ROUND_RESULTS,
      };
    }
    return { roundId: round.id, effect, phase: round.phase };
  }

  /** Récapitulatif complet d'une manche révélée (lieu, rôles, scores). */
  async getRoundResult(roundId: string): Promise<RoundResult> {
    const round = await this.getRoundOrThrow(roundId);
    const [roles, game] = await Promise.all([
      this.roleRepository.find({ where: { roundId } }),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
    ]);
    if (!game) {
      throw new NotFoundException('SpyfallGame not found');
    }
    return { round, roles, scores: await this.getScores(game.sessionId) };
  }

  /** Scores cumulés de la session, triés par points décroissants. */
  async getScores(sessionId: string): Promise<ISpyfallScore[]> {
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

  /** Échéance du chrono à partir de maintenant, `null` sans chrono. */
  private discussionDeadline(game: SpyfallGame | null): Date | null {
    const minutes = game?.discussionMinutes ?? null;
    return minutes
      ? new Date(Date.now() + (DISCUSSION_OVERRIDE_MS ?? minutes * 60_000))
      : null;
  }

  /**
   * Revient en discussion après un vote : mêmes lieu et rôles, votes effacés,
   * chrono relancé, et l'annonce de ce qui s'est passé.
   */
  private async resumeDiscussion(
    game: SpyfallGame,
    roundId: string,
    eliminatedId: string | null,
    patch: { eliminatedIds: string[] | null },
  ): Promise<SpyfallRound> {
    const players = await this.playerService.findBySessionId(game.sessionId);
    const pseudo = players.find((p) => p.id === eliminatedId)?.pseudo;
    await this.voteRepository.delete({ roundId });
    await this.roundRepository.update(roundId, {
      ...patch,
      phase: SpyfallPhase.DISCUSSION,
      phaseEndsAt: this.discussionDeadline(game),
      notice: eliminatedId
        ? `${pseudo ?? 'Le joueur désigné'} était innocent. La discussion reprend.`
        : "Égalité : personne n'est éliminé. La discussion reprend.",
    });
    await this.gameRepository.update(game.id, {
      status: SpyfallPhase.DISCUSSION,
    });
    return this.getRoundOrThrow(roundId);
  }

  /**
   * Après un départ, avec la règle `until-found` : clôt la manche au profit de
   * l'imposteur s'il ne reste que lui et un innocent.
   */
  private async endIfImposterAlone(round: SpyfallRound): Promise<boolean> {
    const playing =
      round.phase === SpyfallPhase.ROLE_REVEAL ||
      round.phase === SpyfallPhase.DISCUSSION ||
      round.phase === SpyfallPhase.VOTE;
    if (round.rule !== 'until-found' || !playing) {
      return false;
    }
    const [roles, present, game] = await Promise.all([
      this.roleRepository.find({ where: { roundId: round.id } }),
      this.presentPlayerIds(round.id),
      this.gameRepository.findOne({ where: { id: round.gameId } }),
    ]);
    if (!game || !isImposterAlone(roles, present, round.eliminatedIds ?? [])) {
      return false;
    }
    for (const role of roles.filter((r) => r.isImposter)) {
      await this.addPoints(game.sessionId, role.playerId, 1);
    }
    await this.roundRepository.update(round.id, {
      phase: SpyfallPhase.ROUND_RESULTS,
      phaseEndsAt: null,
    });
    await this.gameRepository.update(game.id, {
      status: SpyfallPhase.ROUND_RESULTS,
    });
    return true;
  }

  /** Joueurs toujours inscrits dans la session de la manche. */
  private async presentPlayerIds(roundId: string): Promise<Set<string>> {
    const round = await this.getRoundOrThrow(roundId);
    const game = await this.gameRepository.findOne({
      where: { id: round.gameId },
    });
    if (!game) {
      return new Set();
    }
    const players = await this.playerService.findBySessionId(game.sessionId);
    return new Set(players.map((p) => p.id));
  }

  /** Refuse une action qui n'a pas lieu dans la phase attendue de la manche. */
  private assertPhase(round: SpyfallRound, expected: SpyfallPhase): void {
    if (round.phase !== expected) {
      throw new BadRequestException(
        "Cette action n'est plus possible à ce moment de la manche",
      );
    }
  }

  private async getRoundOrThrow(roundId: string): Promise<SpyfallRound> {
    const round = await this.roundRepository.findOne({
      where: { id: roundId },
    });
    if (!round) {
      throw new NotFoundException('SpyfallRound not found');
    }
    return round;
  }
}

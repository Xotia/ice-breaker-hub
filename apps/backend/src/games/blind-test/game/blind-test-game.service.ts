import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  BlindTestPhase,
  IBlindTestScore,
  IBlindTestState,
} from '@blind-test/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { BlindTestGame } from '../entities/blind-test-game.entity';
import { MAX_PEOPLE, MIN_PEOPLE } from './blind-test.constants';
import {
  addPoint,
  buzz,
  markCorrect,
  markWrong,
  newExtract,
  openBuzzers,
  rankScores,
  reconcile,
  skip,
  successorAnimator,
} from './blind-test-game.logic';

const NOT_ANIMATOR = "Action réservée à l'animateur";

/**
 * Logique de jeu Blind Test côté serveur (hors WebSocket). Les décisions de
 * règles sont dans `blind-test-game.logic.ts` ; ce service gère la persistance.
 *
 * Atomicité : chaque méthode lit puis écrit la partie. Elles doivent donc
 * toutes s'exécuter dans la file de la session (`SessionSerializer`, voir la
 * gateway) : une seule à la fois, dans l'ordre de réception. Le premier buzz
 * reçu prend la main, le suivant trouve l'extrait déjà pris et est refusé.
 * Aucune méthode ne rend la main entre le contrôle d'un buzz et son écriture
 * autrement que par ces lectures et écritures de la partie elle-même.
 *
 * Les actions de l'animateur et les buzz hors de propos (tardif, double,
 * joueur bloqué, extrait précédent) sont ignorés : elles rendent `false`.
 */
@Injectable()
export class BlindTestGameService {
  constructor(
    @InjectRepository(BlindTestGame)
    private readonly gameRepository: Repository<BlindTestGame>,
    private readonly playerService: PlayerService,
  ) {}

  /** L'animateur d'une nouvelle partie est le créateur, c'est-à-dire l'hôte. */
  async getOrCreateGame(
    sessionId: string,
    creatorId: string | null,
  ): Promise<BlindTestGame> {
    const existing = await this.findGame(sessionId);
    if (existing) {
      return existing;
    }
    return this.gameRepository.save(
      this.gameRepository.create({
        id: uuidv4(),
        sessionId,
        animatorId: creatorId,
        scores: {},
        extract: null,
      }),
    );
  }

  findGame(sessionId: string): Promise<BlindTestGame | null> {
    return this.gameRepository.findOne({ where: { sessionId } });
  }

  static isStarted(game: BlindTestGame | null): boolean {
    return game?.extract != null;
  }

  /** Joueurs qui peuvent buzzer : tous les non-partis, animateur exclu. */
  private async eligibleIds(game: BlindTestGame): Promise<string[]> {
    const players = await this.playerService.findBySessionId(game.sessionId);
    return players.filter((p) => p.id !== game.animatorId).map((p) => p.id);
  }

  private async requireGame(sessionId: string): Promise<BlindTestGame> {
    const game = await this.findGame(sessionId);
    if (!game) {
      throw new BadRequestException('Partie introuvable');
    }
    return game;
  }

  private async requireAnimator(
    sessionId: string,
    playerId: string,
  ): Promise<BlindTestGame> {
    const game = await this.requireGame(sessionId);
    if (game.animatorId !== playerId) {
      throw new BadRequestException(NOT_ANIMATOR);
    }
    return game;
  }

  /** Lance le premier extrait : l'animateur et 2 joueurs au moins, 10 personnes au plus. */
  async start(sessionId: string, playerId: string): Promise<void> {
    const game = await this.requireAnimator(sessionId, playerId);
    if (BlindTestGameService.isStarted(game)) {
      throw new BadRequestException('La partie est déjà lancée');
    }
    const people = (await this.playerService.findBySessionId(sessionId)).length;
    if (people < MIN_PEOPLE) {
      throw new BadRequestException(
        `Il faut l'animateur et au moins ${MIN_PEOPLE - 1} joueurs`,
      );
    }
    if (people > MAX_PEOPLE) {
      throw new BadRequestException(
        `${MAX_PEOPLE} personnes au maximum : ${people} dans la partie`,
      );
    }
    game.extract = newExtract(1);
    await this.gameRepository.save(game);
  }

  /** Ouvre les buzzers de l'extrait `extractNumber`. */
  async open(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
  ): Promise<boolean> {
    return this.animatorAction(sessionId, playerId, extractNumber, (game) =>
      openBuzzers(game.extract!),
    );
  }

  /**
   * Un joueur buzze. `true` si le buzz est accepté (il a la main), `false`
   * s'il est ignoré : tardif, double, joueur bloqué ou animateur, extrait
   * précédent, buzzers fermés.
   */
  async buzz(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
  ): Promise<boolean> {
    const game = await this.findGame(sessionId);
    if (!game?.extract) {
      return false;
    }
    const result = buzz(
      game.extract,
      playerId,
      extractNumber,
      await this.eligibleIds(game),
    );
    if (!result.accepted) {
      return false;
    }
    game.extract = result.extract;
    await this.gameRepository.save(game);
    return true;
  }

  /** Bonne réponse : +1 au joueur qui a la main, extrait terminé. */
  async correct(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
  ): Promise<boolean> {
    return this.animatorAction(sessionId, playerId, extractNumber, (game) => {
      const result = markCorrect(game.extract!);
      if (result.scorerId) {
        game.scores = addPoint(game.scores, result.scorerId);
      }
      return result.extract;
    });
  }

  /** Mauvaise réponse : le joueur est bloqué, les buzzers rouvrent pour les autres. */
  async wrong(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
  ): Promise<boolean> {
    return this.animatorAction(sessionId, playerId, extractNumber, async (g) =>
      markWrong(g.extract!, await this.eligibleIds(g)),
    );
  }

  /** « Passer l'extrait » : terminé sans point. */
  async skip(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
  ): Promise<boolean> {
    return this.animatorAction(sessionId, playerId, extractNumber, (game) =>
      skip(game.extract!),
    );
  }

  /** Extrait suivant : `extractNumber` est celui de l'extrait terminé. */
  async next(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
  ): Promise<boolean> {
    const game = await this.requireAnimator(sessionId, playerId);
    const extract = game.extract;
    if (
      !extract ||
      extract.number !== extractNumber ||
      extract.phase !== BlindTestPhase.ENDED
    ) {
      return false;
    }
    game.extract = newExtract(extract.number + 1);
    await this.gameRepository.save(game);
    return true;
  }

  /**
   * L'hôte prend le rôle d'animateur quand l'animateur est déconnecté. Il sort
   * du classement ; s'il avait la main sur l'extrait, les buzzers rouvrent.
   */
  async becomeAnimator(sessionId: string, playerId: string): Promise<boolean> {
    const game = await this.requireGame(sessionId);
    if (game.animatorId === playerId) {
      return false;
    }
    const current = game.animatorId
      ? await this.playerService.findById(game.animatorId)
      : null;
    if (current && !current.leftAt && current.socketId) {
      throw new BadRequestException("L'animateur est connecté");
    }
    game.animatorId = playerId;
    if (game.extract) {
      game.extract = reconcile(game.extract, await this.eligibleIds(game));
    }
    await this.gameRepository.save(game);
    return true;
  }

  /**
   * Suite d'un départ définitif (joueur déjà marqué parti). Si c'est
   * l'animateur, l'hôte en place (`hostPlayerId`, déjà mis à jour) prend sa
   * place. Rend le nouvel animateur, ou `null` s'il ne change pas.
   */
  async handleDeparture(
    sessionId: string,
    leavingId: string,
    hostPlayerId: string | null,
  ): Promise<{ newAnimatorId: string | null }> {
    const game = await this.findGame(sessionId);
    if (!game) {
      return { newAnimatorId: null };
    }
    let newAnimatorId: string | null = null;
    if (game.animatorId === leavingId) {
      const remaining = (await this.playerService.findBySessionId(sessionId))
        .map((p) => p.id)
        .filter((id) => id !== leavingId);
      newAnimatorId = successorAnimator(hostPlayerId, remaining, leavingId);
      game.animatorId = newAnimatorId;
    }
    if (game.extract) {
      game.extract = reconcile(game.extract, await this.eligibleIds(game));
    }
    await this.gameRepository.save(game);
    return { newAnimatorId };
  }

  /** État complet de la partie, identique pour tous les destinataires. */
  async buildState(sessionId: string): Promise<IBlindTestState> {
    const game = await this.findGame(sessionId);
    if (!game) {
      return { animatorId: null, started: false, extract: null, scores: [] };
    }
    return {
      animatorId: game.animatorId,
      started: BlindTestGameService.isStarted(game),
      extract: game.extract,
      scores: rankScores(game.scores, await this.eligibleIds(game)),
    };
  }

  /**
   * Classement final : joueurs restants (animateur exclu) et joueurs partis
   * qui ont des points.
   */
  async getFinalScores(sessionId: string): Promise<IBlindTestScore[]> {
    const game = await this.findGame(sessionId);
    if (!game) {
      return [];
    }
    const everyone = await this.playerService.findAllBySessionId(sessionId);
    const ids = everyone
      .filter(
        (p) =>
          p.id !== game.animatorId &&
          (!p.leftAt || (game.scores[p.id] ?? 0) > 0),
      )
      .map((p) => p.id);
    return rankScores(game.scores, ids);
  }

  /** Action de l'animateur sur l'extrait en cours : ignorée si le numéro ou la phase ne correspondent plus. */
  private async animatorAction(
    sessionId: string,
    playerId: string,
    extractNumber: unknown,
    apply: (
      game: BlindTestGame,
    ) =>
      | NonNullable<BlindTestGame['extract']>
      | Promise<NonNullable<BlindTestGame['extract']>>,
  ): Promise<boolean> {
    const game = await this.requireAnimator(sessionId, playerId);
    const extract = game.extract;
    if (!extract || extract.number !== extractNumber) {
      return false;
    }
    const next = await apply(game);
    if (next === extract) {
      return false;
    }
    game.extract = next;
    await this.gameRepository.save(game);
    return true;
  }
}

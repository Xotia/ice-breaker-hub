// uuid est publié en ESM : jest ne le charge pas ; on le remplace par un compteur.
let uuidCounter = 0;
jest.mock('uuid', () => ({ v4: () => `uuid-${++uuidCounter}` }));

import { BadRequestException } from '@nestjs/common';
import { RankKingPhase } from '@rank-king/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { RANK_KING_THEMES } from '../data/rank-king-themes';
import { RankKingGame } from '../entities/rank-king-game.entity';
import { RankKingGameService } from './rank-king-game.service';

const SESSION = 'S1';

interface FakePlayer {
  id: string;
  pseudo: string;
  avatar: string;
  socketId: string | null;
}

/** Dépôt en mémoire : comme une base, il rend des copies de ce qui a été enregistré. */
class FakeRepository {
  private row: string | null = null;
  create(data: Partial<RankKingGame>): RankKingGame {
    return data as RankKingGame;
  }
  save(game: RankKingGame): Promise<RankKingGame> {
    this.row = JSON.stringify(game);
    return Promise.resolve(JSON.parse(this.row) as RankKingGame);
  }
  findOne(): Promise<RankKingGame | null> {
    return Promise.resolve(
      this.row ? (JSON.parse(this.row) as RankKingGame) : null,
    );
  }
}

function makeService(playerCount: number) {
  const players: FakePlayer[] = Array.from({ length: playerCount }, (_, i) => ({
    id: `p${i + 1}`,
    pseudo: `Joueur${i + 1}`,
    avatar: '🦊',
    socketId: `sock${i + 1}`,
  }));
  const playerService = {
    findBySessionId: () => Promise.resolve([...players]),
  } as unknown as PlayerService;
  const service = new RankKingGameService(
    new FakeRepository() as never,
    playerService,
  );
  return { service, players };
}

/** Lance une manche, le Roi classe tout le monde dans l'ordre d'arrivée. */
async function startAndRank(
  service: RankKingGameService,
  players: FakePlayer[],
) {
  const round = await service.startRound(SESSION);
  const ranking = players.filter((p) => p.id !== round.kingId).map((p) => p.id);
  await service.submitRanking(SESSION, round.id, round.kingId, ranking);
  return round;
}

describe('lancement d’une partie', () => {
  it('refuse moins de 4 joueurs', async () => {
    const { service } = makeService(3);
    await expect(service.startRound(SESSION)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('refuse plus de 10 joueurs', async () => {
    const { service } = makeService(11);
    await expect(service.startRound(SESSION)).rejects.toThrow(/10 joueurs/);
  });

  it.each([
    [4, 4],
    [5, 5],
    [8, 6],
  ])('%i joueurs : %i manches par défaut', async (count, rounds) => {
    const { service } = makeService(count);
    await service.startRound(SESSION);
    expect((await service.findGame(SESSION))?.totalRounds).toBe(rounds);
  });

  it('respecte le nombre de manches choisi par l’hôte', async () => {
    const { service } = makeService(5);
    await service.updateConfig(SESSION, 2);
    await service.startRound(SESSION);
    expect((await service.findGame(SESSION))?.totalRounds).toBe(2);
  });

  it('refuse un nombre de manches hors limites ou après le lancement', async () => {
    const { service } = makeService(5);
    await expect(service.updateConfig(SESSION, 0)).rejects.toThrow();
    await expect(service.updateConfig(SESSION, 11)).rejects.toThrow();
    await service.updateConfig(SESSION, null);
    await service.startRound(SESSION);
    await expect(service.updateConfig(SESSION, 3)).rejects.toThrow(
      /déjà lancée/,
    );
  });

  it('ne lance pas une manche tant que la précédente n’est pas révélée', async () => {
    const { service } = makeService(4);
    await service.startRound(SESSION);
    await expect(service.startRound(SESSION)).rejects.toThrow(/déjà en cours/);
  });
});

describe('tirage des thèmes et du Roi sur une partie', () => {
  it('chaque joueur est Roi une fois, sans thème répété, 4 propositions distinctes dont le vrai', async () => {
    const { service, players } = makeService(6);
    const kings: string[] = [];
    const themes: string[] = [];
    for (let i = 0; i < 6; i++) {
      const round = await startAndRank(service, players);
      kings.push(round.kingId);
      themes.push(service.themeOf(round));
      const options = service.optionsOf(round);
      expect(new Set(options).size).toBe(4);
      expect(options[round.correctIndex]).toBe(service.themeOf(round));
      await service.resolveVote(SESSION, round.id);
    }
    expect([...kings].sort()).toEqual(players.map((p) => p.id).sort());
    expect(new Set(themes).size).toBe(6);
    await expect(service.startRound(SESSION)).rejects.toThrow(/manches/);
  });

  it('tient 80 manches de thèmes sans répétition', async () => {
    const { service } = makeService(4);
    const seen = new Set<number>();
    // Rejoue des manches annulées : elles consomment un thème sans compter.
    for (let i = 0; i < RANK_KING_THEMES.length; i++) {
      const round = await service.startRound(SESSION);
      expect(seen.has(round.themeId)).toBe(false);
      seen.add(round.themeId);
      await service.cancelRound(SESSION);
    }
    expect(seen.size).toBe(80);
    await expect(service.startRound(SESSION)).rejects.toThrow(/thèmes/);
  });
});

describe('confidentialité du thème', () => {
  it('une manche en classement ne montre ni le thème ni les propositions à un non-Roi', async () => {
    const { service, players } = makeService(4);
    const round = await service.startRound(SESSION);
    const game = (await service.findGame(SESSION)) as RankKingGame;
    const nonKing = players.find((p) => p.id !== round.kingId)!;

    const view = service.toRoundView(game, round, nonKing.id);
    const json = JSON.stringify(view);

    expect(view.options).toBeNull();
    for (const theme of RANK_KING_THEMES) {
      expect(json).not.toContain(theme);
    }
    expect(json).not.toContain('themeId');
    expect(json).not.toContain('correctIndex');
  });

  it('pendant le vote, un non-Roi ne reçoit que 4 propositions, sans indication de la bonne', async () => {
    const { service, players } = makeService(4);
    const round = await startAndRank(service, players);
    const game = (await service.findGame(SESSION)) as RankKingGame;
    const nonKing = players.find((p) => p.id !== round.kingId)!;

    const view = service.toRoundView(
      game,
      game.round!,
      nonKing.id,
    ) as unknown as Record<string, unknown>;
    const json = JSON.stringify(view);

    expect(view.phase).toBe(RankKingPhase.VOTE);
    expect(view.options).toHaveLength(4);
    expect(Object.keys(view).sort()).toEqual(
      [
        'hasVoted',
        'id',
        'kingId',
        'myVote',
        'options',
        'phase',
        'ranking',
        'roundNumber',
        'totalRounds',
        'voteRemainingMs',
      ].sort(),
    );
    expect(json).not.toContain('correctIndex');
    expect(json).not.toContain('themeId');
    // Les 3 leurres et le vrai thème sont les seuls thèmes présents.
    const present = RANK_KING_THEMES.filter((t) => json.includes(t));
    expect(present.sort()).toEqual([...(view.options as string[])].sort());
  });

  it('le vote d’un joueur n’est visible que de lui', async () => {
    const { service, players } = makeService(4);
    const round = await startAndRank(service, players);
    const voter = players.find((p) => p.id !== round.kingId)!;
    const other = players.find(
      (p) => p.id !== round.kingId && p.id !== voter.id,
    )!;
    await service.castVote(SESSION, round.id, voter.id, 2);
    const game = (await service.findGame(SESSION)) as RankKingGame;

    expect(service.toRoundView(game, game.round!, voter.id).myVote).toBe(2);
    expect(service.toRoundView(game, game.round!, other.id).myVote).toBeNull();
    expect(service.toRoundView(game, game.round!, other.id).hasVoted).toEqual([
      voter.id,
    ]);
  });
});

describe('classement du Roi', () => {
  it('passe la manche au vote et fige les pseudos classés', async () => {
    const { service, players } = makeService(4);
    await service.updateVoteSeconds(SESSION, 30);
    const round = await service.startRound(SESSION);
    const others = players.filter((p) => p.id !== round.kingId);
    const submitted = await service.submitRanking(
      SESSION,
      round.id,
      round.kingId,
      [...others].reverse().map((p) => p.id),
    );
    expect(submitted.phase).toBe(RankKingPhase.VOTE);
    expect(submitted.voteEndsAt).toBeGreaterThan(Date.now());
    expect(submitted.ranking?.map((r) => r.pseudo)).toEqual(
      [...others].reverse().map((p) => p.pseudo),
    );
  });

  it('refuse un classement venant d’un autre joueur ou incomplet', async () => {
    const { service, players } = makeService(4);
    const round = await service.startRound(SESSION);
    const others = players
      .filter((p) => p.id !== round.kingId)
      .map((p) => p.id);
    await expect(
      service.submitRanking(SESSION, round.id, others[0], others),
    ).rejects.toThrow(/Roi/);
    await expect(
      service.submitRanking(SESSION, round.id, round.kingId, others.slice(1)),
    ).rejects.toThrow(/chaque autre joueur/);
    await expect(
      service.submitRanking(SESSION, round.id, round.kingId, [
        round.kingId,
        ...others.slice(1),
      ]),
    ).rejects.toThrow();
  });
});

describe('vote et score', () => {
  it('fait gagner +2 à chaque joueur qui a trouvé et +1 par devineur au Roi', async () => {
    const { service, players } = makeService(5);
    const round = await startAndRank(service, players);
    const [v1, v2, v3, v4] = players
      .filter((p) => p.id !== round.kingId)
      .map((p) => p.id);
    const wrong = (round.correctIndex + 1) % 4;
    await service.castVote(SESSION, round.id, v1, round.correctIndex);
    await service.castVote(SESSION, round.id, v2, round.correctIndex);
    await service.castVote(SESSION, round.id, v3, wrong);
    // v4 n'a pas voté.

    const revealed = await service.resolveVote(SESSION, round.id);
    expect(revealed?.phase).toBe(RankKingPhase.REVEAL);
    expect(revealed?.correctPlayerIds.sort()).toEqual([v1, v2].sort());

    const scores = Object.fromEntries(
      (await service.getScores(SESSION)).map((s) => [s.playerId, s.points]),
    );
    expect(scores).toEqual({ [v1]: 2, [v2]: 2, [round.kingId]: 2 });
    expect(scores[v3]).toBeUndefined();
    expect(scores[v4]).toBeUndefined();
  });

  it('permet de changer son vote jusqu’à la clôture', async () => {
    const { service, players } = makeService(4);
    const round = await startAndRank(service, players);
    const voter = players.find((p) => p.id !== round.kingId)!.id;
    const wrong = (round.correctIndex + 1) % 4;
    await service.castVote(SESSION, round.id, voter, wrong);
    await service.castVote(SESSION, round.id, voter, round.correctIndex);
    const revealed = await service.resolveVote(SESSION, round.id);
    expect(revealed?.correctPlayerIds).toEqual([voter]);
  });

  it('refuse le vote du Roi, un choix invalide et un vote hors phase', async () => {
    const { service, players } = makeService(4);
    const round = await service.startRound(SESSION);
    const voter = players.find((p) => p.id !== round.kingId)!.id;
    await expect(service.castVote(SESSION, round.id, voter, 0)).rejects.toThrow(
      /pas ouvert/,
    );

    const { service: s2, players: p2 } = makeService(4);
    const r2 = await startAndRank(s2, p2);
    const voter2 = p2.find((p) => p.id !== r2.kingId)!.id;
    await expect(s2.castVote(SESSION, r2.id, r2.kingId, 0)).rejects.toThrow(
      /Roi/,
    );
    await expect(s2.castVote(SESSION, r2.id, voter2, 4)).rejects.toThrow(
      /invalide/,
    );
    await expect(s2.castVote(SESSION, 'autre', voter2, 0)).rejects.toThrow(
      /introuvable/,
    );
  });

  it('ne résout une manche qu’une fois (échéance et fin anticipée peuvent se croiser)', async () => {
    const { service, players } = makeService(4);
    const round = await startAndRank(service, players);
    const voter = players.find((p) => p.id !== round.kingId)!.id;
    await service.castVote(SESSION, round.id, voter, round.correctIndex);
    expect(await service.resolveVote(SESSION, round.id)).not.toBeNull();
    expect(await service.resolveVote(SESSION, round.id)).toBeNull();
    const total = (await service.getScores(SESSION)).reduce(
      (sum, s) => sum + s.points,
      0,
    );
    expect(total).toBe(3);
    expect((await service.findGame(SESSION))?.completedRounds).toBe(1);
  });

  it('détecte la fin anticipée quand tous les votants connectés ont voté', async () => {
    const { service, players } = makeService(4);
    const round = await startAndRank(service, players);
    const voters = players.filter((p) => p.id !== round.kingId);
    expect(await service.isVoteComplete(SESSION)).toBe(false);
    await service.castVote(SESSION, round.id, voters[0].id, 0);
    await service.castVote(SESSION, round.id, voters[1].id, 1);
    expect(await service.isVoteComplete(SESSION)).toBe(false);
    voters[2].socketId = null; // coupé : on ne l'attend pas
    expect(await service.isVoteComplete(SESSION)).toBe(true);
  });
});

describe('départs et annulation', () => {
  it('le départ du Roi annule la manche, sans points ni manche comptée', async () => {
    const { service, players } = makeService(5);
    const round = await startAndRank(service, players);
    const voter = players.find((p) => p.id !== round.kingId)!.id;
    await service.castVote(SESSION, round.id, voter, round.correctIndex);

    const result = await service.handleDeparture(SESSION, round.kingId);
    expect(result).toEqual({ cancelled: true, voteChanged: false });

    const game = (await service.findGame(SESSION)) as RankKingGame;
    expect(game.round?.cancelled).toBe(true);
    expect(game.round?.phase).toBe(RankKingPhase.REVEAL);
    expect(game.completedRounds).toBe(0);
    expect(await service.getScores(SESSION)).toEqual([]);
    expect(await service.resolveVote(SESSION, round.id)).toBeNull();
  });

  it('le Roi quitte pendant le classement : la manche est annulée aussi', async () => {
    const { service } = makeService(5);
    const round = await service.startRound(SESSION);
    const result = await service.handleDeparture(SESSION, round.kingId);
    expect(result.cancelled).toBe(true);
    // La partie reprend avec une nouvelle manche, un autre thème.
    const next = await service.startRound(SESSION);
    expect(next.themeId).not.toBe(round.themeId);
    expect(next.number).toBe(1);
  });

  it('le départ d’un votant retire son vote', async () => {
    const { service, players } = makeService(5);
    const round = await startAndRank(service, players);
    const [v1, v2] = players.filter((p) => p.id !== round.kingId);
    await service.castVote(SESSION, round.id, v1.id, round.correctIndex);
    await service.castVote(SESSION, round.id, v2.id, round.correctIndex);

    const result = await service.handleDeparture(SESSION, v1.id);
    expect(result).toEqual({ cancelled: false, voteChanged: true });
    const revealed = await service.resolveVote(SESSION, round.id);
    expect(revealed?.correctPlayerIds).toEqual([v2.id]);
  });

  it('un départ sans manche active ne change rien', async () => {
    const { service } = makeService(5);
    expect(await service.handleDeparture(SESSION, 'p1')).toEqual({
      cancelled: false,
      voteChanged: false,
    });
  });

  it('la manche annulée par l’hôte ne rapporte rien et peut être rejouée', async () => {
    const { service } = makeService(4);
    await service.startRound(SESSION);
    const cancelled = await service.cancelRound(SESSION);
    expect(cancelled?.cancelled).toBe(true);
    expect(await service.cancelRound(SESSION)).toBeNull();
    const next = await service.startRound(SESSION);
    expect(next.number).toBe(1);
  });
});

describe('chrono du vote', () => {
  it('est absent par défaut : le vote n’a pas d’échéance', async () => {
    const { service, players } = makeService(4);
    const round = await startAndRank(service, players);
    const game = (await service.findGame(SESSION)) as RankKingGame;
    expect(game.round!.voteEndsAt).toBeNull();
    expect(
      service.toRoundView(game, game.round!, round.kingId).voteRemainingMs,
    ).toBeNull();
  });

  it('réglé, il est envoyé en temps restant', async () => {
    const { service, players } = makeService(4);
    await service.updateVoteSeconds(SESSION, 90);
    const round = await startAndRank(service, players);
    const game = (await service.findGame(SESSION)) as RankKingGame;
    const left = service.toRoundView(game, game.round!, round.kingId)
      .voteRemainingMs as number;
    expect(left).toBeGreaterThan(89_000);
    expect(left).toBeLessThanOrEqual(90_000);
  });

  it('refuse une autre valeur, ou un réglage après le lancement', async () => {
    const { service } = makeService(4);
    for (const value of [0, 31, 600, '30', 1.5]) {
      await expect(service.updateVoteSeconds(SESSION, value)).rejects.toThrow(
        /chrono du vote/,
      );
    }
    await service.updateVoteSeconds(SESSION, null);
    await service.startRound(SESSION);
    await expect(service.updateVoteSeconds(SESSION, 30)).rejects.toThrow(
      /déjà lancée/,
    );
  });
});

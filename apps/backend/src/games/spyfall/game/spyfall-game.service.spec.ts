// uuid est publié en ESM : jest ne le charge pas, et ces tests n'en ont pas besoin.
jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

import { BadRequestException } from '@nestjs/common';
import { SpyfallPhase } from '@spyfall/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SpyfallGameService } from './spyfall-game.service';

const IMPOSTEUR = 'p1';
const JOUEURS = [IMPOSTEUR, 'p2', 'p3', 'p4'];

/** Dépôts en mémoire, juste ce qu'utilisent les méthodes testées. */
function createFixture(
  votes: [voter: string, voted: string][],
  phase = SpyfallPhase.VOTE,
) {
  const round = { id: 'R', gameId: 'G', phase, location: 'Plage' };
  const game = {
    id: 'G',
    sessionId: 'S',
    status: phase,
    currentRoundNumber: 1,
    discussionMinutes: null as number | null,
  };
  const points = new Map<string, number>();

  const roundRepo = {
    findOne: () => Promise.resolve({ ...round }),
    update: (_id: string, patch: Partial<typeof round>) =>
      Promise.resolve(Object.assign(round, patch)),
  };
  const gameRepo = {
    findOne: () => Promise.resolve(game),
    update: (_id: string, patch: Partial<typeof game>) =>
      Promise.resolve(Object.assign(game, patch)),
  };
  const roleRepo = {
    find: () =>
      Promise.resolve(
        JOUEURS.map((playerId) => ({
          playerId,
          isImposter: playerId === IMPOSTEUR,
        })),
      ),
  };
  const voteRepo = {
    find: () =>
      Promise.resolve(
        votes.map(([voterId, votedPlayerId]) => ({ voterId, votedPlayerId })),
      ),
  };
  const scoreRepo = {
    findOne: () => Promise.resolve(null),
    find: () =>
      Promise.resolve(
        [...points].map(([playerId, n]) => ({ playerId, points: n })),
      ),
    create: (score: { playerId: string; points: number }) => score,
    save: (score: { playerId: string; points: number }) =>
      Promise.resolve(points.set(score.playerId, score.points)),
  };
  const players = {
    findBySessionId: () => Promise.resolve(JOUEURS.map((id) => ({ id }))),
  };

  const service = new SpyfallGameService(
    gameRepo as never,
    roundRepo as never,
    roleRepo as never,
    voteRepo as never,
    scoreRepo as never,
    players as unknown as PlayerService,
  );
  return { service, round, game, points };
}

describe('SpyfallGameService — vote', () => {
  it('ouvre la devinette quand l’imposteur est désigné, +1 par innocent', async () => {
    const { service, round, game, points } = createFixture([
      ['p2', IMPOSTEUR],
      ['p3', IMPOSTEUR],
      [IMPOSTEUR, 'p2'],
    ]);

    const result = await service.resolveVotes('R');

    expect(result.wasImposter).toBe(true);
    expect(round.phase).toBe(SpyfallPhase.BONUS_GUESS);
    expect(game.status).toBe(SpyfallPhase.BONUS_GUESS);
    expect([...points]).toEqual([
      ['p2', 1],
      ['p3', 1],
      ['p4', 1],
    ]);
  });

  it.each<[string, [string, string][], string | null]>([
    [
      'innocent désigné',
      [
        ['p3', 'p2'],
        ['p4', 'p2'],
      ],
      'p2',
    ],
    [
      'égalité',
      [
        ['p2', IMPOSTEUR],
        [IMPOSTEUR, 'p2'],
      ],
      null,
    ],
    ['aucun vote', [], null],
  ])(
    'va droit aux résultats, sans devinette : %s',
    async (_cas, votes, accuse) => {
      const { service, round, game, points } = createFixture(votes);

      const result = await service.resolveVotes('R');

      expect(result).toMatchObject({
        accusedPlayerId: accuse,
        wasImposter: false,
      });
      expect(round.phase).toBe(SpyfallPhase.ROUND_RESULTS);
      expect(game.status).toBe(SpyfallPhase.ROUND_RESULTS);
      expect([...points]).toEqual([[IMPOSTEUR, 1]]);

      // Ni devinette, ni second décompte des points.
      await expect(service.submitBonusGuess('R', 'Plage')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.resolveVotes('R')).rejects.toThrow(
        BadRequestException,
      );
      expect([...points]).toEqual([[IMPOSTEUR, 1]]);
    },
  );

  it('refuse une devinette avant la fin du vote', async () => {
    const { service, points } = createFixture([], SpyfallPhase.VOTE);

    await expect(service.submitBonusGuess('R', 'Plage')).rejects.toThrow(
      BadRequestException,
    );
    expect(points.size).toBe(0);
  });
});

describe('SpyfallGameService — chrono', () => {
  it.each([null, 3, 5, 8, 10])('accepte %s en salle d’attente', async (min) => {
    const { service, game } = createFixture([]);
    game.currentRoundNumber = 0;

    await expect(service.setDiscussionMinutes('S', min)).resolves.toBe(min);
    expect(game.discussionMinutes).toBe(min);
  });

  it.each([0, 4, -5, 600, '5', undefined])('refuse %p', async (minutes) => {
    const { service, game } = createFixture([]);
    game.currentRoundNumber = 0;

    await expect(service.setDiscussionMinutes('S', minutes)).rejects.toThrow(
      BadRequestException,
    );
    expect(game.discussionMinutes).toBeNull();
  });

  it('refuse un réglage une fois la partie lancée', async () => {
    const { service, game } = createFixture([]);

    await expect(service.setDiscussionMinutes('S', 5)).rejects.toThrow(
      BadRequestException,
    );
    expect(game.discussionMinutes).toBeNull();
  });

  it('sans chrono, la discussion n’a pas d’échéance ; sinon elle en a une', async () => {
    const sans = createFixture([], SpyfallPhase.ROLE_REVEAL);
    await expect(sans.service.startDiscussion('R')).resolves.toMatchObject({
      phaseEndsAt: null,
    });

    const avec = createFixture([], SpyfallPhase.ROLE_REVEAL);
    avec.game.discussionMinutes = 3;
    const avant = Date.now();
    const round = await avec.service.startDiscussion('R');
    expect(round.phaseEndsAt!.getTime()).toBeGreaterThanOrEqual(
      avant + 180_000,
    );
  });
});

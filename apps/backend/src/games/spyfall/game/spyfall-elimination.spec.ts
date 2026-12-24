// uuid est publié en ESM : jest ne le charge pas. Chaque appel doit rester unique.
let mockIds = 0;
jest.mock('uuid', () => ({ v4: () => `uuid-${++mockIds}` }));

import { SpyfallEvents, SpyfallPhase, type SpyfallRule } from '@spyfall/shared';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { PlayerService } from '../../../auth/player/player.service';
import { SpyfallGameService } from './spyfall-game.service';
import { SpyfallGateway } from './spyfall.gateway';

type Row = Record<string, unknown>;

/** Dépôt en mémoire : assez de TypeORM pour le service. */
function repo(rows: Row[] = []) {
  const match = (where: Row) => (row: Row) =>
    Object.entries(where).every(([key, value]) => row[key] === value);
  return {
    rows,
    findOne: ({ where }: { where: Row }) => {
      const row = rows.find(match(where));
      return Promise.resolve(row ? { ...row } : null);
    },
    find: ({ where }: { where: Row }) =>
      Promise.resolve(rows.filter(match(where)).map((row) => ({ ...row }))),
    create: (row: Row) => ({ ...row }),
    save: (input: Row | Row[]) => {
      for (const row of [input].flat()) {
        const known = rows.find((r) => r.id === row.id);
        if (known) Object.assign(known, row);
        else rows.push({ ...row });
      }
      return Promise.resolve(input);
    },
    update: (id: string, patch: Row) => {
      Object.assign(
        rows.find((r) => r.id === id)!,
        patch,
      );
      return Promise.resolve();
    },
    delete: (where: Row) => {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (match(where)(rows[i])) rows.splice(i, 1);
      }
      return Promise.resolve();
    },
  };
}

const IMPOSTEUR = 'p1';

/** Manche au vote : `p1` est l'imposteur, `p2` à `pN` sont innocents. */
function createFixture(
  count: number,
  rule: SpyfallRule = 'until-found',
  minutes: number | null = null,
) {
  const ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  const players = ids.map((id) => ({
    id,
    pseudo: id.toUpperCase(),
    socketId: `s-${id}` as string | null,
    leftAt: null as Date | null,
  }));
  const games = repo([
    {
      id: 'G',
      sessionId: 'S',
      currentRoundNumber: 1,
      status: SpyfallPhase.VOTE,
      discussionMinutes: minutes,
      rule,
    },
  ]);
  const rounds = repo([
    {
      id: 'R',
      gameId: 'G',
      roundNumber: 1,
      phase: SpyfallPhase.VOTE,
      location: 'Plage',
      phaseEndsAt: null,
      guessedLocation: null,
      accusedPlayerId: null,
      cancelled: false,
      rule,
      eliminatedIds: null,
      notice: null,
    },
  ]);
  const roles = repo(
    ids.map((playerId) => ({
      id: `role-${playerId}`,
      roundId: 'R',
      playerId,
      isImposter: playerId === IMPOSTEUR,
      activity: playerId === IMPOSTEUR ? null : `activité ${playerId}`,
    })),
  );
  const votes = repo();
  const scores = repo();
  const playerService = {
    findBySessionId: () => Promise.resolve(players.filter((p) => !p.leftAt)),
  };
  const service = new SpyfallGameService(
    games as never,
    rounds as never,
    roles as never,
    votes as never,
    scores as never,
    playerService as unknown as PlayerService,
  );

  const round = () => rounds.rows[0];
  const reopen = () => service.startVote('R');
  /** Tous les votants attendus désignent `target`, qui désigne un autre. */
  const accuse = async (target: string) => {
    const out = (round().eliminatedIds as string[] | null) ?? [];
    const voters = players.filter((p) => !p.leftAt && !out.includes(p.id));
    for (const voter of voters) {
      const other = voters.find((p) => p.id !== target)!.id;
      await service.castVote(
        'R',
        voter.id,
        voter.id === target ? other : target,
      );
    }
    return service.resolveVotes('R');
  };
  const leave = (id: string) => {
    players.find((p) => p.id === id)!.leftAt = new Date();
    return service.handleDeparture('S', id);
  };
  const points = async () =>
    Object.fromEntries(
      (await service.getScores('S')).map((s) => [s.playerId, s.points]),
    );

  return {
    service,
    players,
    playerService,
    round,
    votes,
    accuse,
    reopen,
    leave,
    points,
  };
}

describe('Spyfall — jusqu’à trouver l’imposteur', () => {
  it('à 3, le premier innocent éliminé donne la manche à l’imposteur', async () => {
    const f = createFixture(3);

    const result = await f.accuse('p2');

    expect(result.resumed).toBeNull();
    expect(f.round()).toMatchObject({
      phase: SpyfallPhase.ROUND_RESULTS,
      accusedPlayerId: 'p2',
      eliminatedIds: ['p2'],
    });
    expect(await f.points()).toEqual({ [IMPOSTEUR]: 1 });
  });

  it.each([4, 5, 8])(
    'à %i, les éliminations s’enchaînent ; un seul point à l’imposteur, à la fin',
    async (count) => {
      const f = createFixture(count);
      // Il faut éliminer tous les innocents sauf un.
      for (let n = 2; n < count - 1; n++) {
        const result = await f.accuse(`p${n}`);
        expect(result.resumed).toMatchObject({
          phase: SpyfallPhase.DISCUSSION,
          location: 'Plage',
          accusedPlayerId: null,
          notice: `P${n} était innocent. La discussion reprend.`,
        });
        expect(f.votes.rows).toHaveLength(0);
        expect(await f.points()).toEqual({});
        await f.reopen();
      }

      const last = await f.accuse(`p${count - 1}`);

      expect(last.resumed).toBeNull();
      expect(f.round().phase).toBe(SpyfallPhase.ROUND_RESULTS);
      expect(f.round().eliminatedIds).toHaveLength(count - 2);
      expect(await f.points()).toEqual({ [IMPOSTEUR]: 1 });
    },
  );

  it.each([4, 5, 8])(
    'à %i, l’imposteur démasqué après une élimination : l’éliminé marque aussi',
    async (count) => {
      const f = createFixture(count);
      await f.accuse('p2');
      await f.reopen();

      const result = await f.accuse(IMPOSTEUR);

      expect(result).toMatchObject({ wasImposter: true, resumed: null });
      expect(f.round().phase).toBe(SpyfallPhase.BONUS_GUESS);
      const points = await f.points();
      expect(Object.keys(points).sort()).toEqual(
        Array.from({ length: count - 1 }, (_, i) => `p${i + 2}`),
      );
      expect(new Set(Object.values(points))).toEqual(new Set([1]));
    },
  );

  it.each([3, 4, 5, 8])(
    'à %i, égalité ou aucun vote : personne n’est éliminé',
    async (count) => {
      const f = createFixture(count);
      const tie = 'Égalité : personne n’est éliminé. La discussion reprend.';

      const empty = await f.service.resolveVotes('R');
      expect(empty.resumed?.notice).toBe(tie.replace('’', "'"));

      await f.reopen();
      await f.service.castVote('R', 'p2', 'p3');
      await f.service.castVote('R', 'p3', 'p2');
      const tied = await f.service.resolveVotes('R');

      expect(tied.resumed?.notice).toBe(tie.replace('’', "'"));
      expect(f.round().eliminatedIds).toBeNull();
      expect(f.votes.rows).toHaveLength(0);
      expect(await f.points()).toEqual({});
    },
  );

  it('un éliminé ne vote plus, ne peut plus être désigné et n’est pas attendu', async () => {
    const f = createFixture(5);
    await f.accuse('p2');
    await f.reopen();

    await expect(f.service.castVote('R', 'p2', 'p3')).rejects.toThrow(
      'éliminé',
    );
    await expect(f.service.castVote('R', 'p3', 'p2')).rejects.toThrow(
      'plus dans la manche',
    );
    for (const voter of ['p1', 'p3', 'p4']) {
      await f.service.castVote('R', voter, 'p5');
    }
    // p5 coupé : avec p2 éliminé, plus personne n'est attendu.
    expect(await f.service.isVoteComplete('S', 'R')).toBe(false);
    f.players[4].socketId = null;
    expect(await f.service.isVoteComplete('S', 'R')).toBe(true);
  });

  it('relance le chrono quand il est réglé', async () => {
    const f = createFixture(4, 'until-found', 3);
    const before = Date.now();

    const result = await f.service.resolveVotes('R');

    expect(result.resumed!.phaseEndsAt!.getTime()).toBeGreaterThanOrEqual(
      before + 180_000,
    );
  });

  it.each([SpyfallPhase.ROLE_REVEAL, SpyfallPhase.DISCUSSION, 'VOTE'])(
    'un innocent parti (%s) qui n’en laisse qu’un : l’imposteur gagne',
    async (phase) => {
      const f = createFixture(4);
      await f.accuse('p2');
      f.round().phase = phase;

      const result = await f.leave('p3');

      expect(result).toMatchObject({
        effect: 'imposter-wins',
        phase: SpyfallPhase.ROUND_RESULTS,
      });
      expect(f.round().phase).toBe(SpyfallPhase.ROUND_RESULTS);
      expect(await f.points()).toEqual({ [IMPOSTEUR]: 1 });
    },
  );

  it.each<[number, string]>([
    [5, 'p3'],
    [4, 'p2'], // l'éliminé lui-même
  ])('à %i, le départ de %s ne change pas la manche', async (count, leaver) => {
    const f = createFixture(count);
    await f.accuse('p2');

    await expect(f.leave(leaver)).resolves.toMatchObject({ effect: 'none' });
    expect(f.round().phase).toBe(SpyfallPhase.DISCUSSION);
    expect(await f.points()).toEqual({});
  });

  it('le départ de l’imposteur annule toujours la manche', async () => {
    const f = createFixture(5);
    await f.accuse('p2');

    await expect(f.leave(IMPOSTEUR)).resolves.toMatchObject({
      effect: 'cancel-round',
    });
    expect(await f.points()).toEqual({});
  });

  it('refuse un réglage inconnu, ou une fois la partie lancée', async () => {
    const f = createFixture(3);

    await expect(f.service.setRule('S', 'autre')).rejects.toThrow(
      'Règle non proposée',
    );
    await expect(f.service.setRule('S', 'single')).rejects.toThrow(
      "salle d'attente",
    );
  });
});

describe('Spyfall — une seule accusation', () => {
  it.each([3, 4, 8])(
    'à %i, un innocent désigné termine la manche',
    async (count) => {
      const f = createFixture(count, 'single');

      const result = await f.accuse('p2');

      expect(result.resumed).toBeNull();
      expect(f.round()).toMatchObject({
        phase: SpyfallPhase.ROUND_RESULTS,
        eliminatedIds: null,
      });
      await expect(f.leave('p3')).resolves.toMatchObject({ effect: 'none' });
    },
  );
});

describe('Spyfall — passerelle, discussion reprise', () => {
  function createGateway(count: number) {
    const f = createFixture(count);
    const sent: [string, unknown][] = [];
    const gateway = new SpyfallGateway(
      f.service,
      f.playerService as never,
      {
        findOne: () =>
          Promise.resolve({ hostPlayerId: IMPOSTEUR, endedAt: null }),
      } as never,
      {} as never,
      new SessionSerializer(),
    );
    Object.assign(gateway, {
      server: {
        to: () => ({
          emit: (event: string, payload: unknown) =>
            sent.push([event, payload]),
        }),
      },
    });
    const host = { id: 'h', emit: jest.fn() };
    (gateway as unknown as { contexts: Map<string, object> }).contexts.set(
      'h',
      {
        playerId: IMPOSTEUR,
        sessionId: 'S',
      },
    );
    return { f, gateway, host, sent };
  }

  it('deux clôtures simultanées n’éliminent qu’un joueur, et rien ne fuit', async () => {
    const { f, gateway, host, sent } = createGateway(5);
    await f.service.castVote('R', 'p3', 'p2');

    await Promise.all([
      gateway.handleResolveVotes(host as never, { roundId: 'R' }),
      gateway.handleResolveVotes(host as never, { roundId: 'R' }),
    ]);

    expect(f.round().eliminatedIds).toEqual(['p2']);
    expect(host.emit).not.toHaveBeenCalled();
    expect(sent).toEqual([
      [
        SpyfallEvents.PHASE_CHANGED,
        {
          phase: SpyfallPhase.DISCUSSION,
          phaseRemainingMs: null,
          notice: 'P2 était innocent. La discussion reprend.',
          eliminatedIds: ['p2'],
        },
      ],
    ]);
  });
});

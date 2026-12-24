// uuid est publié en ESM : jest ne le charge pas ; on le remplace par un compteur.
let uuidCounter = 0;
jest.mock('uuid', () => ({ v4: () => `uuid-${++uuidCounter}` }));

import { RankKingEvents, RankKingPhase } from '@rank-king/shared';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { RankKingGame } from '../entities/rank-king-game.entity';
import { RankKingGameService } from './rank-king-game.service';
import { RankKingGateway } from './rank-king.gateway';

/** Passerelle sur une manche à 5 joueurs, au vote ; « p5 » est l'hôte. */
async function voting(voteSeconds: number | null) {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({
    id,
    pseudo: id,
    avatar: '',
    socketId: id,
    leftAt: null as Date | null,
  }));
  const present = () => players.filter((p) => !p.leftAt);
  const playerService = {
    findBySessionId: () => Promise.resolve(present()),
    findAllBySessionId: () => Promise.resolve(players),
    findById: (id: string) =>
      Promise.resolve(players.find((p) => p.id === id) ?? null),
  };
  let row = '';
  const repository = {
    create: (data: RankKingGame) => data,
    save: (game: RankKingGame) => {
      row = JSON.stringify(game);
      return Promise.resolve(game);
    },
    findOne: () =>
      Promise.resolve(row ? (JSON.parse(row) as RankKingGame) : null),
  };
  const service = new RankKingGameService(
    repository as never,
    playerService as never,
  );
  const gateway = new RankKingGateway(
    service,
    playerService as never,
    {
      findOne: () => Promise.resolve({ hostPlayerId: 'p5', endedAt: null }),
    } as never,
    {
      leave: (id: string) => {
        players.find((p) => p.id === id)!.leftAt = new Date();
        return Promise.resolve({ hostChanged: false, remaining: 4 });
      },
    } as never,
    new SessionSerializer(),
  );
  const sent: [string, any][] = [];
  Object.assign(gateway, {
    server: {
      to: () => ({
        emit: (event: string, payload: unknown) => sent.push([event, payload]),
      }),
    },
  });
  const contexts = (gateway as unknown as { contexts: Map<string, object> })
    .contexts;
  const client = (playerId: string) => {
    contexts.set(playerId, { playerId, sessionId: 'S' });
    return { id: playerId, emit: jest.fn(), leave: jest.fn() } as never;
  };

  await service.updateVoteSeconds('S', voteSeconds);
  const round = await service.startRound('S');
  const others = players.map((p) => p.id).filter((id) => id !== round.kingId);
  await gateway.handleSubmitRanking(client(round.kingId), {
    roundId: round.id,
    ranking: others,
  });
  const ended = () =>
    sent
      .filter(([event]) => event === (RankKingEvents.ROUND_ENDED as string))
      .map(([, payload]) => payload as { timeUp: boolean });
  const phase = async () => (await service.getRound('S'))!.phase;
  return { gateway, round, others, client, sent, ended, phase };
}

describe('RankKingGateway — vote avec ou sans chrono', () => {
  afterEach(() => jest.useRealTimers());

  it('sans chrono : aucun minuteur, seul l’hôte clôt le vote', async () => {
    jest.useFakeTimers();
    const f = await voting(null);
    expect(jest.getTimerCount()).toBe(0);
    expect(f.sent.at(-1)![1]).toMatchObject({ voteRemainingMs: null });
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(await f.phase()).toBe(RankKingPhase.VOTE);

    const guest = f.others.find((id) => id !== 'p5')!;
    await f.gateway.handleCloseVote(f.client(guest), { roundId: f.round.id });
    expect(await f.phase()).toBe(RankKingPhase.VOTE);

    await f.gateway.handleCloseVote(f.client('p5'), { roundId: f.round.id });
    await f.gateway.handleCloseVote(f.client('p5'), { roundId: f.round.id });
    expect(f.ended()).toEqual([expect.objectContaining({ timeUp: false })]);
  });

  it('avec chrono : la fin du temps clôt le vote et le signale', async () => {
    jest.useFakeTimers();
    const f = await voting(30);
    await jest.advanceTimersByTimeAsync(31_000);
    await (
      f.gateway as unknown as { serializer: SessionSerializer }
    ).serializer.run('S', () => Promise.resolve());
    expect(f.ended()).toEqual([expect.objectContaining({ timeUp: true })]);
  });

  it('le départ du dernier votant attendu clôt le vote', async () => {
    const f = await voting(null);
    const [leaver, ...voters] = f.others;
    for (const id of voters) {
      await f.gateway.handleCastVote(f.client(id), {
        roundId: f.round.id,
        optionIndex: 0,
      });
    }
    expect(await f.phase()).toBe(RankKingPhase.VOTE);

    await f.gateway.handleLeaveGame(f.client(leaver));
    expect(await f.phase()).toBe(RankKingPhase.REVEAL);
  });
});

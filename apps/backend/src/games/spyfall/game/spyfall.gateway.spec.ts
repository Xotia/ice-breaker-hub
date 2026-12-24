// uuid est publié en ESM : jest ne le charge pas, et ces tests n'en ont pas besoin.
jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

import { SpyfallEvents, SpyfallPhase } from '@spyfall/shared';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { SpyfallGateway } from './spyfall.gateway';

/** Passerelle avec un hôte « h » et un invité « i » déjà dans la partie. */
function createFixture(phase: SpyfallPhase) {
  const round = { id: 'R', phase };
  const gameService = {
    getActiveRound: jest.fn(() => Promise.resolve({ ...round })),
    setDiscussionMinutes: jest.fn(),
    skipBonusGuess: jest.fn(),
    startDiscussion: jest.fn(() => {
      round.phase = SpyfallPhase.DISCUSSION;
      return Promise.resolve({
        ...round,
        phaseEndsAt: new Date(Date.now() + 1000),
      });
    }),
    startVote: jest.fn(() => {
      if (round.phase !== SpyfallPhase.DISCUSSION) {
        return Promise.reject(new Error('phase'));
      }
      round.phase = SpyfallPhase.VOTE;
      return Promise.resolve({ ...round });
    }),
  };
  const sessionService = {
    findOne: () => Promise.resolve({ hostPlayerId: 'h', endedAt: null }),
  };
  const serializer = new SessionSerializer();
  const gateway = new SpyfallGateway(
    gameService as never,
    {} as never,
    sessionService as never,
    {} as never,
    serializer,
  );
  const sent: [string, unknown][] = [];
  const emit = (event: string, payload: unknown) => sent.push([event, payload]);
  Object.assign(gateway, { server: { to: () => ({ emit }) } });

  const client = (playerId: string) => {
    const socket = { id: playerId, emit: jest.fn() };
    (gateway as unknown as { contexts: Map<string, object> }).contexts.set(
      playerId,
      { playerId, sessionId: 'S' },
    );
    return socket;
  };
  const phases = () =>
    sent
      .filter(([event]) => event === (SpyfallEvents.PHASE_CHANGED as string))
      .map(([, payload]) => (payload as { phase: SpyfallPhase }).phase);

  return {
    sent,
    gateway,
    gameService,
    serializer,
    host: client('h') as never,
    guest: client('i') as never,
    phases,
  };
}

describe('SpyfallGateway — actions de l’hôte', () => {
  afterEach(() => jest.useRealTimers());

  it('refuse à un invité le réglage, le vote et le saut de la devinette', async () => {
    const { gateway, gameService, guest } = createFixture(
      SpyfallPhase.DISCUSSION,
    );

    await gateway.handleSetConfig(guest, { discussionMinutes: 5 });
    await gateway.handleStartVote(guest, { roundId: 'R' });
    await gateway.handleSkipGuess(guest, { roundId: 'R' });

    expect(gameService.setDiscussionMinutes).not.toHaveBeenCalled();
    expect(gameService.startVote).not.toHaveBeenCalled();
    expect(gameService.skipBonusGuess).not.toHaveBeenCalled();
  });

  it('« Passer au vote » annule le chrono : un seul passage au vote', async () => {
    jest.useFakeTimers();
    const { gateway, gameService, host, phases } = createFixture(
      SpyfallPhase.ROLE_REVEAL,
    );
    await gateway.handleStartDiscussion(host, { roundId: 'R' });
    expect(jest.getTimerCount()).toBe(1);

    await gateway.handleStartVote(host, { roundId: 'R' });
    expect(jest.getTimerCount()).toBe(0);
    await jest.advanceTimersByTimeAsync(2000);

    expect(gameService.startVote).toHaveBeenCalledTimes(1);
    expect(phases()).toEqual([SpyfallPhase.DISCUSSION, SpyfallPhase.VOTE]);
  });

  it('un clic arrivé après la fin du chrono ne rouvre rien et ne signale rien', async () => {
    jest.useFakeTimers();
    const { gateway, gameService, serializer, host, phases } = createFixture(
      SpyfallPhase.ROLE_REVEAL,
    );
    await gateway.handleStartDiscussion(host, { roundId: 'R' });

    await jest.advanceTimersByTimeAsync(2000);
    await serializer.run('S', () => Promise.resolve());
    await gateway.handleStartVote(host, { roundId: 'R' });

    expect(gameService.startVote).toHaveBeenCalledTimes(1);
    expect(phases()).toEqual([SpyfallPhase.DISCUSSION, SpyfallPhase.VOTE]);
    expect((host as { emit: jest.Mock }).emit).not.toHaveBeenCalled();
  });

  it.each([
    ['le chrono', true],
    ['l’hôte', false],
  ])('passage au vote par %s : timeUp = %s', async (_, timeUp) => {
    jest.useFakeTimers();
    const { gateway, serializer, host, sent } = createFixture(
      SpyfallPhase.ROLE_REVEAL,
    );
    await gateway.handleStartDiscussion(host, { roundId: 'R' });
    expect(sent[0][1]).toMatchObject({ phaseRemainingMs: 1000 });
    if (timeUp) {
      await jest.advanceTimersByTimeAsync(2000);
      await serializer.run('S', () => Promise.resolve());
    } else {
      await gateway.handleStartVote(host, { roundId: 'R' });
    }

    expect(sent[1][1]).toMatchObject({ phaseRemainingMs: null, timeUp });
  });
});

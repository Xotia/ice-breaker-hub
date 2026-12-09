// uuid est publié en ESM : jest ne le charge pas, et ces tests n'en ont pas besoin.
jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

import { Player } from '../entities/player.entity';
import { Session } from '../entities/session.entity';
import { PlayerService } from '../player/player.service';
import { SessionService } from '../session/session.service';
import { SessionSerializer } from './session-serializer';
import {
  DEFAULT_HOST_GRACE_MS,
  SessionMembershipService,
} from './session-membership.service';

const SESSION_ID = 'S1';

/** Mémoire minimale : de quoi simuler PlayerService et SessionService. */
function createFixture(pseudos: string[]) {
  const session = {
    id: SESSION_ID,
    hostPlayerId: null as string | null,
    endedAt: null as Date | null,
  };
  const players: Player[] = pseudos.map((pseudo, index) => ({
    id: pseudo,
    pseudo,
    avatar: '🙂',
    sessionId: SESSION_ID,
    socketId: `socket-${pseudo}`,
    joinedAt: new Date(1_000 + index),
    leftAt: null,
    session: undefined as never,
  }));
  session.hostPlayerId = players[0].id;

  const playerService = {
    findById: jest.fn((id: string) =>
      Promise.resolve(players.find((p) => p.id === id) ?? null),
    ),
    findBySessionId: jest.fn(() =>
      Promise.resolve(
        players
          .filter((p) => !p.leftAt)
          .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime()),
      ),
    ),
    markLeft: jest.fn((id: string) => {
      const player = players.find((p) => p.id === id)!;
      player.leftAt = new Date();
      player.socketId = null;
      return Promise.resolve();
    }),
  };
  const sessionService = {
    findOne: jest.fn(() => Promise.resolve(session as unknown as Session)),
    setHost: jest.fn((_id: string, hostPlayerId: string | null) => {
      session.hostPlayerId = hostPlayerId;
      return Promise.resolve();
    }),
    markEnded: jest.fn(() => {
      session.endedAt = new Date();
      return Promise.resolve();
    }),
  };
  const service = new SessionMembershipService(
    playerService as unknown as PlayerService,
    sessionService as unknown as SessionService,
    new SessionSerializer(),
  );
  const disconnect = (id: string) => {
    players.find((p) => p.id === id)!.socketId = null;
  };
  const reconnect = (id: string) => {
    players.find((p) => p.id === id)!.socketId = `socket-${id}-bis`;
  };
  return { service, session, players, disconnect, reconnect };
}

describe('SessionMembershipService', () => {
  afterEach(() => {
    jest.useRealTimers();
    delete process.env.HOST_GRACE_MS;
  });

  describe('pickSuccessor', () => {
    it("suit l'ordre d'arrivée, pas l'ordre de la liste", async () => {
      const { service, players } = createFixture(['Ana', 'Ben', 'Chloe']);
      // Chloe est arrivée avant Ben.
      players[2].joinedAt = new Date(1_000 + 0.5);
      expect((await service.pickSuccessor(SESSION_ID, 'Ana'))?.id).toBe(
        'Chloe',
      );
    });

    it('ignore les joueurs coupés et les partis', async () => {
      const { service, players, disconnect } = createFixture([
        'Ana',
        'Ben',
        'Chloe',
        'Dan',
      ]);
      disconnect('Ben');
      players[2].leftAt = new Date();
      expect((await service.pickSuccessor(SESSION_ID, 'Ana'))?.id).toBe('Dan');
    });

    it("renvoie null si personne d'autre n'est connecté", async () => {
      const { service, disconnect } = createFixture(['Ana', 'Ben']);
      disconnect('Ben');
      expect(await service.pickSuccessor(SESSION_ID, 'Ana')).toBeNull();
    });
  });

  describe('leave', () => {
    it("transmet la main aussitôt quand l'hôte part", async () => {
      const { service, session } = createFixture(['Ana', 'Ben', 'Chloe']);
      const outcome = await service.leave('Ana');
      expect(outcome).toMatchObject({
        hostChanged: true,
        hostPlayerId: 'Ben',
        remaining: 2,
      });
      expect(session.hostPlayerId).toBe('Ben');
    });

    it("saute le suivant s'il est coupé", async () => {
      const { service, disconnect } = createFixture(['Ana', 'Ben', 'Chloe']);
      disconnect('Ben');
      const outcome = await service.leave('Ana');
      expect(outcome?.hostPlayerId).toBe('Chloe');
    });

    it("ne change pas l'hôte quand un autre joueur part", async () => {
      const { service, session } = createFixture(['Ana', 'Ben', 'Chloe']);
      const outcome = await service.leave('Ben');
      expect(outcome).toMatchObject({ hostChanged: false, remaining: 2 });
      expect(session.hostPlayerId).toBe('Ana');
    });

    it('signale le passage sous le seuil du jeu', async () => {
      const { service } = createFixture(['Ana', 'Ben', 'Chloe']);
      expect((await service.leave('Ben', 3))?.belowMinimum).toBe(true);
      const roomy = createFixture(['Ana', 'Ben', 'Chloe', 'Dan']);
      expect((await roomy.service.leave('Ben', 3))?.belowMinimum).toBe(false);
    });

    it('renvoie null pour un joueur déjà parti', async () => {
      const { service } = createFixture(['Ana', 'Ben', 'Chloe']);
      await service.leave('Ben');
      expect(await service.leave('Ben')).toBeNull();
    });
  });

  describe('hôte coupé', () => {
    it(`passe la main après ${DEFAULT_HOST_GRACE_MS / 1000} s sans retour`, async () => {
      jest.useFakeTimers();
      const { service, session, disconnect } = createFixture([
        'Ana',
        'Ben',
        'Chloe',
      ]);
      const onHandover = jest.fn();
      disconnect('Ana');
      await service.markDisconnected('Ana', SESSION_ID, onHandover);

      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS - 1);
      expect(session.hostPlayerId).toBe('Ana');
      expect(onHandover).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(1);
      expect(session.hostPlayerId).toBe('Ben');
      expect(onHandover).toHaveBeenCalledWith(SESSION_ID, 'Ben');
    });

    it("ne change rien si l'hôte revient avant la fin du délai", async () => {
      jest.useFakeTimers();
      const { service, session, disconnect, reconnect } = createFixture([
        'Ana',
        'Ben',
      ]);
      const onHandover = jest.fn();
      disconnect('Ana');
      await service.markDisconnected('Ana', SESSION_ID, onHandover);
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS - 5_000);
      reconnect('Ana');
      await service.markReconnected('Ana', SESSION_ID);
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS);
      expect(session.hostPlayerId).toBe('Ana');
      expect(onHandover).not.toHaveBeenCalled();
    });

    it("ne lance aucun minuteur pour un joueur qui n'est pas l'hôte", async () => {
      jest.useFakeTimers();
      const { service, session, disconnect } = createFixture(['Ana', 'Ben']);
      const onHandover = jest.fn();
      disconnect('Ben');
      await service.markDisconnected('Ben', SESSION_ID, onHandover);
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS * 2);
      expect(session.hostPlayerId).toBe('Ana');
      expect(onHandover).not.toHaveBeenCalled();
    });

    it("garde l'hôte si personne d'autre n'est connecté", async () => {
      jest.useFakeTimers();
      const { service, session, disconnect } = createFixture(['Ana', 'Ben']);
      const onHandover = jest.fn();
      disconnect('Ana');
      disconnect('Ben');
      await service.markDisconnected('Ana', SESSION_ID, onHandover);
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS);
      expect(session.hostPlayerId).toBe('Ana');
      expect(onHandover).not.toHaveBeenCalled();
    });

    it('lit le délai dans HOST_GRACE_MS', async () => {
      jest.useFakeTimers();
      process.env.HOST_GRACE_MS = '500';
      const { service, session, disconnect } = createFixture(['Ana', 'Ben']);
      disconnect('Ana');
      await service.markDisconnected('Ana', SESSION_ID, jest.fn());
      await jest.advanceTimersByTimeAsync(500);
      expect(session.hostPlayerId).toBe('Ben');
    });

    it("ne passe pas la main si l'hôte est parti entre-temps", async () => {
      jest.useFakeTimers();
      const { service, session, disconnect } = createFixture([
        'Ana',
        'Ben',
        'Chloe',
      ]);
      const onHandover = jest.fn();
      disconnect('Ana');
      await service.markDisconnected('Ana', SESSION_ID, onHandover);
      await service.leave('Ana'); // passation immédiate à Ben
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS * 2);
      expect(session.hostPlayerId).toBe('Ben');
      expect(onHandover).not.toHaveBeenCalled();
    });

    it("nettoie le minuteur à la fin de la partie et à l'arrêt du module", async () => {
      jest.useFakeTimers();
      const first = createFixture(['Ana', 'Ben']);
      first.disconnect('Ana');
      await first.service.markDisconnected('Ana', SESSION_ID, jest.fn());
      await first.service.end(SESSION_ID);
      expect(jest.getTimerCount()).toBe(0);

      const second = createFixture(['Ana', 'Ben']);
      second.disconnect('Ana');
      await second.service.markDisconnected('Ana', SESSION_ID, jest.fn());
      second.service.onModuleDestroy();
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe('markReconnected', () => {
    it("rend l'hôte au joueur qui revient quand la session n'en a plus", async () => {
      const { service, session } = createFixture(['Ana', 'Ben']);
      session.hostPlayerId = null;
      expect(await service.markReconnected('Ben', SESSION_ID)).toBe('Ben');
      expect(session.hostPlayerId).toBe('Ben');
    });

    it("ne change rien quand l'hôte revient lui-même", async () => {
      const { service, session } = createFixture(['Ana', 'Ben']);
      expect(await service.markReconnected('Ana', SESSION_ID)).toBeNull();
      expect(session.hostPlayerId).toBe('Ana');
    });

    it('hôte fantôme : le délai a expiré sans autre connecté, la main passe au premier retour', async () => {
      jest.useFakeTimers();
      const { service, session, disconnect, reconnect } = createFixture([
        'Ana',
        'Ben',
        'Chloe',
      ]);
      const onHandover = jest.fn();
      disconnect('Ana');
      disconnect('Ben');
      disconnect('Chloe');
      await service.markDisconnected('Ana', SESSION_ID, onHandover);
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS);
      expect(session.hostPlayerId).toBe('Ana'); // personne pour la reprendre

      reconnect('Chloe');
      expect(await service.markReconnected('Chloe', SESSION_ID)).toBe('Chloe');
      expect(session.hostPlayerId).toBe('Chloe');
    });

    it("n'anticipe pas le délai : l'hôte coupé garde sa place tant que le minuteur tourne", async () => {
      jest.useFakeTimers();
      const { service, session, disconnect, reconnect } = createFixture([
        'Ana',
        'Ben',
      ]);
      disconnect('Ana');
      disconnect('Ben');
      await service.markDisconnected('Ana', SESSION_ID, jest.fn());
      reconnect('Ben');
      expect(await service.markReconnected('Ben', SESSION_ID)).toBeNull();
      expect(session.hostPlayerId).toBe('Ana');
    });
  });

  describe('successeur parti', () => {
    it('le départ du successeur nommé relance la passation vers le suivant', async () => {
      const { service, session } = createFixture([
        'Ana',
        'Ben',
        'Chloe',
        'Dan',
      ]);
      await service.leave('Ana'); // Ben devient hôte
      expect(session.hostPlayerId).toBe('Ben');
      const outcome = await service.leave('Ben');
      expect(outcome?.hostPlayerId).toBe('Chloe');
      expect(session.hostPlayerId).toBe('Chloe');
    });

    it('la passation après délai ne choisit jamais un joueur parti', async () => {
      jest.useFakeTimers();
      const { service, session, disconnect } = createFixture([
        'Ana',
        'Ben',
        'Chloe',
      ]);
      disconnect('Ana');
      await service.markDisconnected('Ana', SESSION_ID, jest.fn());
      await service.leave('Ben'); // Ben, successeur naturel, part pendant le délai
      await jest.advanceTimersByTimeAsync(DEFAULT_HOST_GRACE_MS);
      expect(session.hostPlayerId).toBe('Chloe');
    });
  });

  describe('end', () => {
    it('pose la fin une seule fois', async () => {
      const { service, session } = createFixture(['Ana', 'Ben', 'Chloe']);
      expect(await service.end(SESSION_ID)).toBe(true);
      expect(session.endedAt).not.toBeNull();
      expect(await service.end(SESSION_ID)).toBe(false);
    });
  });
});

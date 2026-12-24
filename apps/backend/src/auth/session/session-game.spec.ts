// uuid est publié en ESM : jest ne le charge pas, et ces tests n'en ont pas besoin.
jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

import { BadRequestException } from '@nestjs/common';
import { SessionSerializer } from '../membership/session-serializer';
import { BlindTestGateway } from '../../games/blind-test/game/blind-test.gateway';
import { RankKingGateway } from '../../games/rank-king/game/rank-king.gateway';
import { SpyfallGateway } from '../../games/spyfall/game/spyfall.gateway';
import { UndercoverGateway } from '../../games/undercover/game/undercover.gateway';
import { SessionController } from './session.controller';
import { refuseOtherGame, type GameId } from './session-game';

describe('jeu d’une session', () => {
  describe('refuseOtherGame', () => {
    const refus = (game: GameId | null, expected: GameId) => {
      const emit = jest.fn();
      const refused = refuseOtherGame({ emit } as never, { game }, expected);
      return { refused, sent: emit.mock.calls as unknown[][] };
    };

    it('dit à quel jeu appartient le code', () => {
      expect(refus('spyfall', 'undercover')).toEqual({
        refused: true,
        sent: [
          [
            'session-refused',
            { message: "Ce code est celui d'une partie de Spyfall." },
          ],
        ],
      });
      expect(refus('undercover', 'spyfall').sent[0][1]).toEqual({
        message: "Ce code est celui d'une partie d'Undercover.",
      });
    });

    it('accepte le bon jeu et une session sans jeu', () => {
      expect(refus('spyfall', 'spyfall')).toEqual({ refused: false, sent: [] });
      expect(refus(null, 'spyfall')).toEqual({ refused: false, sent: [] });
    });
  });

  describe('POST /sessions', () => {
    const create = jest.fn((game: GameId | null) => Promise.resolve({ game }));
    const controller = new SessionController({ create } as never);

    it('enregistre un jeu connu, ou aucun', async () => {
      await expect(controller.create({ game: 'rank-king' })).resolves.toEqual({
        game: 'rank-king',
      });
      await expect(controller.create(undefined)).resolves.toEqual({
        game: null,
      });
      await expect(controller.create({})).resolves.toEqual({ game: null });
    });

    it.each(['tarot', 'toString', '', 3])('refuse le jeu %p (400)', (game) => {
      expect(() => controller.create({ game })).toThrow(BadRequestException);
    });
  });

  const GATEWAYS = [
    ['spyfall', SpyfallGateway],
    ['undercover', UndercoverGateway],
    ['rank-king', RankKingGateway],
    ['blind-test', BlindTestGateway],
  ] as const;

  it.each(GATEWAYS)(
    'la passerelle %s refuse une session d’un autre jeu sans rien enregistrer',
    async (game, Gateway) => {
      const playerService = {
        findById: jest.fn(),
        updateSocketId: jest.fn(),
      };
      const other: GameId = game === 'spyfall' ? 'undercover' : 'spyfall';
      const gateway = new Gateway(
        {} as never,
        playerService as never,
        { findOne: () => Promise.resolve({ game: other }) } as never,
        {} as never,
        new SessionSerializer(),
      );
      const client = { id: 's', data: {}, emit: jest.fn(), join: jest.fn() };

      await gateway.handleJoin(client as never, {
        playerId: 'p',
        sessionId: 'S',
      });

      expect(client.emit.mock.calls).toEqual([
        ['session-refused', expect.anything()],
      ]);
      expect(client.join).not.toHaveBeenCalled();
      expect(playerService.updateSocketId).not.toHaveBeenCalled();
    },
  );

  it('journalise connexion et coupure sans pseudo', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation();
    const player = {
      id: '12345678-abcd-efgh',
      pseudo: 'Secretine',
      sessionId: 'ABCDE',
      leftAt: null,
    };
    const session = { game: 'spyfall', hostPlayerId: null, endedAt: null };
    const gateway = new SpyfallGateway(
      {
        findGame: () => Promise.resolve(null),
        getActiveRound: () => Promise.resolve(null),
      } as never,
      {
        findById: () => Promise.resolve(player),
        updateSocketId: jest.fn(),
        findBySessionId: () => Promise.resolve([player]),
        clearSocketId: () => Promise.resolve(player),
      } as never,
      { findOne: () => Promise.resolve(session) } as never,
      {
        markReconnected: () => Promise.resolve(null),
        markDisconnected: jest.fn(),
      } as never,
      new SessionSerializer(),
    );
    Object.assign(gateway, { server: { to: () => ({ emit: jest.fn() }) } });
    const client = { id: 's', data: {}, emit: jest.fn(), join: jest.fn() };
    const data = { playerId: player.id, sessionId: 'ABCDE' };

    await gateway.handleJoin(client as never, data);
    await gateway.handleJoin(client as never, data); // écran rallumé
    await gateway.handleDisconnect(client as never);

    // Sans l'horodatage qui ouvre chaque ligne.
    expect(
      log.mock.calls.map(([line]) => (line as string).replace(/^\S+ /, '')),
    ).toEqual([
      'info spyfall ABCDE connexion 12345678',
      'info spyfall ABCDE coupure 12345678',
    ]);
    log.mockRestore();
  });
});

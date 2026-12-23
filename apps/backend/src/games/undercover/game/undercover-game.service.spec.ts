// uuid est publié en ESM : jest ne le charge pas, et ces tests n'en ont pas besoin.
jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UndercoverPhase } from '@undercover/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionService } from '../../../auth/session/session.service';
import { UndercoverGameService } from './undercover-game.service';

interface FakeRole {
  id: string;
  roundId: string;
  playerId: string;
  role: 'CIVILIAN' | 'UNDERCOVER' | 'MRWHITE';
  word: string | null;
  eliminated: boolean;
  departed: boolean;
  eliminatedAtTurn: number | null;
}

const role = (
  playerId: string,
  name: FakeRole['role'],
  patch: Partial<FakeRole> = {},
): FakeRole => ({
  id: `role-${playerId}`,
  roundId: 'R',
  playerId,
  role: name,
  word: name === 'MRWHITE' ? null : 'mot',
  eliminated: false,
  departed: false,
  eliminatedAtTurn: null,
  ...patch,
});

interface FakeBuilder {
  insert: () => FakeBuilder;
  into: () => FakeBuilder;
  values: () => FakeBuilder;
  orUpdate: jest.Mock;
}

/** Dépôts en mémoire, juste ce qu'utilisent les méthodes testées. */
function createFixture(options: {
  phase: UndercoverPhase;
  roles: FakeRole[];
  votes?: { voterId: string; votedPlayerId: string }[];
  ended?: boolean;
}) {
  const round = {
    id: 'R',
    gameId: 'G',
    roundNumber: 1,
    phase: options.phase,
    currentTurnNumber: 1,
    civilianWord: 'chat',
    undercoverWord: 'chien',
    turnOrder: [],
    winner: null,
  };
  const game = { id: 'G', sessionId: 'S', currentRoundNumber: 1 };
  const insert = { execute: jest.fn(() => Promise.resolve()) };
  const builder: FakeBuilder = {
    insert: () => builder,
    into: () => builder,
    values: () => builder,
    orUpdate: jest.fn(() => insert),
  };
  const gameRepo = {
    findOne: jest.fn(() => Promise.resolve(game)),
    update: jest.fn(() => Promise.resolve()),
  };
  const roundRepo = {
    findOne: jest.fn(() => Promise.resolve(round)),
    update: jest.fn(() => Promise.resolve()),
  };
  const roleRepo = {
    find: jest.fn(() => Promise.resolve(options.roles)),
    findOne: jest.fn(() => Promise.resolve(options.roles[0] ?? null)),
    update: jest.fn(() => Promise.resolve()),
  };
  const voteRepo = {
    find: jest.fn(() => Promise.resolve(options.votes ?? [])),
    delete: jest.fn(() => Promise.resolve()),
    createQueryBuilder: jest.fn(() => builder),
  };
  const scoreRepo = {
    findOne: jest.fn(() => Promise.resolve(null)),
    find: jest.fn(() => Promise.resolve([])),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
    create: jest.fn((x: unknown) => x),
  };
  const sessionService = {
    findOne: jest.fn(() =>
      Promise.resolve({ id: 'S', endedAt: options.ended ? new Date() : null }),
    ),
  };
  const service = new UndercoverGameService(
    gameRepo as never,
    roundRepo as never,
    roleRepo as never,
    voteRepo as never,
    scoreRepo as never,
    {} as PlayerService,
    sessionService as unknown as SessionService,
  );
  return {
    service,
    round,
    roundRepo,
    roleRepo,
    voteRepo,
    scoreRepo,
    builder,
    insert,
  };
}

/** Rôles neufs à chaque appel : le service les modifie (élimination, départ). */
const baseRoles = () => [
  role('c1', 'CIVILIAN'),
  role('c2', 'CIVILIAN'),
  role('c3', 'CIVILIAN'),
  role('u1', 'UNDERCOVER'),
];

describe('UndercoverGameService', () => {
  describe('castVote', () => {
    it('enregistre un vote valide par une écriture atomique', async () => {
      const { service, builder, insert } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: baseRoles(),
      });
      await service.castVote('R', 1, 'c1', 'u1');
      expect(builder.orUpdate).toHaveBeenCalledWith(
        ['votedPlayerId'],
        ['roundId', 'turnNumber', 'voterId'],
      );
      expect(insert.execute).toHaveBeenCalled();
    });

    it('refuse hors de la phase de vote', async () => {
      const { service, insert } = createFixture({
        phase: UndercoverPhase.DESCRIPTION,
        roles: baseRoles(),
      });
      await expect(service.castVote('R', 1, 'c1', 'u1')).rejects.toThrow(
        BadRequestException,
      );
      expect(insert.execute).not.toHaveBeenCalled();
    });

    it('refuse un tour déjà résolu', async () => {
      const { service } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: baseRoles(),
      });
      await expect(service.castVote('R', 0, 'c1', 'u1')).rejects.toThrow(
        'Ce tour de vote est terminé',
      );
    });

    it.each([
      [
        'un votant éliminé',
        [role('c1', 'CIVILIAN', { eliminated: true })],
        'c1',
        'u1',
      ],
      [
        'un votant parti',
        [role('c1', 'CIVILIAN', { eliminated: true, departed: true })],
        'c1',
        'u1',
      ],
      ['un votant sans rôle', [], 'inconnu', 'u1'],
      [
        'une cible éliminée',
        [role('u1', 'UNDERCOVER', { eliminated: true })],
        'c1',
        'u1',
      ],
      [
        'une cible partie',
        [role('u1', 'UNDERCOVER', { eliminated: true, departed: true })],
        'c1',
        'u1',
      ],
      ['une cible sans rôle', [], 'c1', 'inconnu'],
      ['un vote pour soi', [], 'c1', 'c1'],
    ])('refuse %s', async (_label, extra, voter, target) => {
      const base = baseRoles().filter(
        (r) => !extra.some((e) => e.playerId === r.playerId),
      );
      const { service, insert } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: [...base, ...extra],
      });
      await expect(service.castVote('R', 1, voter, target)).rejects.toThrow(
        BadRequestException,
      );
      expect(insert.execute).not.toHaveBeenCalled();
    });
  });

  describe('resolveVotes', () => {
    it('refuse hors de la phase de vote : pas de double résolution', async () => {
      const { service } = createFixture({
        phase: UndercoverPhase.DESCRIPTION,
        roles: baseRoles(),
      });
      await expect(service.resolveVotes('R', 1)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('refuse un autre numéro de tour', async () => {
      const { service } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: baseRoles(),
      });
      await expect(service.resolveVotes('R', 2)).rejects.toThrow(
        BadRequestException,
      );
    });

    it("n'attribue aucun point une fois la partie terminée", async () => {
      const { service, scoreRepo } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: baseRoles(),
        votes: [
          { voterId: 'c1', votedPlayerId: 'u1' },
          { voterId: 'c2', votedPlayerId: 'u1' },
          { voterId: 'c3', votedPlayerId: 'u1' },
        ],
        ended: true,
      });
      await expect(service.resolveVotes('R', 1)).rejects.toThrow(
        'La partie est terminée',
      );
      expect(scoreRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('submitMrWhiteGuess', () => {
    it('refuse hors de la phase de devinette', async () => {
      const { service } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: [...baseRoles(), role('w1', 'MRWHITE', { eliminated: true })],
      });
      await expect(
        service.submitMrWhiteGuess('R', 'w1', 'chat'),
      ).rejects.toThrow("Ce n'est pas le moment de deviner");
    });
  });

  describe('réponse de Mr. White', () => {
    const guessing = () =>
      createFixture({
        phase: UndercoverPhase.MRWHITE_GUESS,
        roles: [...baseRoles(), role('w1', 'MRWHITE', { eliminated: true })],
      });

    it('garde la proposition sur la manche, qui continue', async () => {
      const { service, roundRepo, scoreRepo } = guessing();
      const result = await service.submitMrWhiteGuess('R', 'w1', '  lion ');
      expect(roundRepo.update).toHaveBeenCalledWith('R', {
        mrWhiteGuess: { guessedWord: 'lion', correct: false },
      });
      expect(result.nextPhase).toBe(UndercoverPhase.DESCRIPTION);
      expect(scoreRepo.save).not.toHaveBeenCalled();
    });

    it.each([
      ['vide', '   '],
      ['trop longue', 'a'.repeat(101)],
      ['qui n’est pas un texte', 42 as unknown as string],
    ])('refuse une proposition %s', async (_label, guess) => {
      const { service, roundRepo } = guessing();
      await expect(
        service.submitMrWhiteGuess('R', 'w1', guess),
      ).rejects.toThrow('de 1 à 100 caractères');
      expect(roundRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('getRoleForPlayer', () => {
    it('ne rend ni rôle ni mot à un joueur parti qui revient', async () => {
      const { service } = createFixture({
        phase: UndercoverPhase.DESCRIPTION,
        roles: [role('c1', 'CIVILIAN', { eliminated: true, departed: true })],
      });
      await expect(service.getRoleForPlayer('R', 'c1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('handleDeparture', () => {
    it('marque le rôle parti, même après la fin de la manche', async () => {
      const { service, roleRepo } = createFixture({
        phase: UndercoverPhase.ROUND_RESULTS,
        roles: baseRoles(),
      });
      const result = await service.handleDeparture('S', 'c1');
      expect(roleRepo.update).toHaveBeenCalledWith('role-c1', {
        departed: true,
      });
      expect(result.phaseChanged).toBe(false);
    });

    it('compte un départ en manche comme une élimination et le marque parti', async () => {
      const { service, roleRepo, voteRepo } = createFixture({
        phase: UndercoverPhase.VOTE,
        roles: baseRoles(),
      });
      await service.handleDeparture('S', 'c1');
      expect(roleRepo.update).toHaveBeenCalledWith('role-c1', {
        departed: true,
      });
      expect(roleRepo.update).toHaveBeenCalledWith('role-c1', {
        eliminated: true,
        eliminatedAtTurn: 1,
      });
      expect(voteRepo.delete).toHaveBeenCalledTimes(2);
    });
  });
});

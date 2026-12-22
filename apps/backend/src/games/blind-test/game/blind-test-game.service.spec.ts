// uuid est publié en ESM : jest ne le charge pas ; on le remplace par un compteur.
let uuidCounter = 0;
jest.mock('uuid', () => ({ v4: () => `uuid-${++uuidCounter}` }));

import { BadRequestException } from '@nestjs/common';
import { BlindTestPhase, ExtractOutcome } from '@blind-test/shared';
import { PlayerService } from '../../../auth/player/player.service';
import { SessionSerializer } from '../../../auth/membership/session-serializer';
import { BlindTestGame } from '../entities/blind-test-game.entity';
import { BlindTestGameService } from './blind-test-game.service';

const SESSION = 'S1';

interface FakePlayer {
  id: string;
  socketId: string | null;
  leftAt: Date | null;
}

/** Dépôt en mémoire : comme une base, il rend des copies, et rend la main à chaque appel. */
class FakeRepository {
  private row: string | null = null;
  create(data: Partial<BlindTestGame>): BlindTestGame {
    return data as BlindTestGame;
  }
  async save(game: BlindTestGame): Promise<BlindTestGame> {
    await Promise.resolve();
    this.row = JSON.stringify(game);
    return JSON.parse(this.row) as BlindTestGame;
  }
  async findOne(): Promise<BlindTestGame | null> {
    await Promise.resolve();
    return this.row ? (JSON.parse(this.row) as BlindTestGame) : null;
  }
}

/** `ids` : le premier est l'animateur (créateur). */
function makeService(ids: string[]) {
  const players: FakePlayer[] = ids.map((id) => ({
    id,
    socketId: `sock-${id}`,
    leftAt: null,
  }));
  const playerService = {
    findBySessionId: async () => {
      await Promise.resolve();
      return players.filter((p) => !p.leftAt);
    },
    findAllBySessionId: () => Promise.resolve([...players]),
    findById: (id: string) =>
      Promise.resolve(players.find((p) => p.id === id) ?? null),
  } as unknown as PlayerService;
  const service = new BlindTestGameService(
    new FakeRepository() as never,
    playerService,
  );
  return { service, players, serializer: new SessionSerializer() };
}

/** Partie lancée : `anim` anime, extrait 1 ouvert. */
async function startedOpen(ids = ['anim', 'ana', 'ben', 'chloe']) {
  const ctx = makeService(ids);
  await ctx.service.getOrCreateGame(SESSION, ids[0]);
  await ctx.service.start(SESSION, ids[0]);
  await ctx.service.open(SESSION, ids[0], 1);
  return ctx;
}

describe('lancement', () => {
  it("l'animateur est le créateur, et lui seul lance", async () => {
    const { service } = makeService(['anim', 'ana', 'ben']);
    const game = await service.getOrCreateGame(SESSION, 'anim');
    expect(game.animatorId).toBe('anim');
    await expect(service.start(SESSION, 'ana')).rejects.toThrow(
      BadRequestException,
    );
    await service.start(SESSION, 'anim');
    const state = await service.buildState(SESSION);
    expect(state.started).toBe(true);
    expect(state.extract?.number).toBe(1);
    expect(state.extract?.phase).toBe(BlindTestPhase.CLOSED);
    await expect(service.start(SESSION, 'anim')).rejects.toThrow(/déjà lancée/);
  });

  it("refuse moins d'un animateur et 2 joueurs", async () => {
    const { service } = makeService(['anim', 'ana']);
    await service.getOrCreateGame(SESSION, 'anim');
    await expect(service.start(SESSION, 'anim')).rejects.toThrow(/au moins/);
  });

  it('refuse plus de 10 personnes', async () => {
    const ids = Array.from({ length: 11 }, (_, i) => `p${i}`);
    const { service } = makeService(ids);
    await service.getOrCreateGame(SESSION, 'p0');
    await expect(service.start(SESSION, 'p0')).rejects.toThrow(/10 personnes/);
  });

  it("l'animateur n'est pas dans le classement", async () => {
    const { service } = makeService(['anim', 'ana', 'ben']);
    await service.getOrCreateGame(SESSION, 'anim');
    const state = await service.buildState(SESSION);
    expect(state.scores.map((s) => s.playerId)).toEqual(['ana', 'ben']);
  });
});

describe('buzz au service', () => {
  it('deux buzz lancés en même temps dans la file de la session : un seul gagnant', async () => {
    const { service, serializer } = await startedOpen();
    const results = await Promise.all([
      serializer.run(SESSION, () => service.buzz(SESSION, 'ana', 1)),
      serializer.run(SESSION, () => service.buzz(SESSION, 'ben', 1)),
      serializer.run(SESSION, () => service.buzz(SESSION, 'chloe', 1)),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    // Le premier reçu gagne : l'ordre de la file est celui de l'appel.
    expect(results).toEqual([true, false, false]);
    const state = await service.buildState(SESSION);
    expect(state.extract?.buzzedBy).toBe('ana');
  });

  it('refuse un buzz tardif, double, de l’animateur, ou d’un extrait précédent', async () => {
    const { service } = await startedOpen();
    expect(await service.buzz(SESSION, 'anim', 1)).toBe(false);
    expect(await service.buzz(SESSION, 'ana', 0)).toBe(false);
    expect(await service.buzz(SESSION, 'ana', 1)).toBe(true);
    expect(await service.buzz(SESSION, 'ana', 1)).toBe(false);
    expect(await service.buzz(SESSION, 'ben', 1)).toBe(false);
    await service.correct(SESSION, 'anim', 1);
    expect(await service.buzz(SESSION, 'ben', 1)).toBe(false);
    await service.next(SESSION, 'anim', 1);
    await service.open(SESSION, 'anim', 2);
    // Un buzz parti pour l'extrait 1 arrive pendant l'extrait 2.
    expect(await service.buzz(SESSION, 'ben', 1)).toBe(false);
    expect(await service.buzz(SESSION, 'ben', 2)).toBe(true);
  });

  it('refuse un buzz avant ouverture des buzzers', async () => {
    const { service } = makeService(['anim', 'ana', 'ben']);
    await service.getOrCreateGame(SESSION, 'anim');
    expect(await service.buzz(SESSION, 'ana', 1)).toBe(false);
    await service.start(SESSION, 'anim');
    expect(await service.buzz(SESSION, 'ana', 1)).toBe(false);
  });
});

describe('jugement et score', () => {
  it('bonne réponse : +1, extrait terminé, puis extrait suivant fermé', async () => {
    const { service } = await startedOpen();
    await service.buzz(SESSION, 'ben', 1);
    expect(await service.correct(SESSION, 'anim', 1)).toBe(true);
    let state = await service.buildState(SESSION);
    expect(state.extract?.outcome).toBe(ExtractOutcome.CORRECT);
    expect(state.scores[0]).toEqual({ playerId: 'ben', points: 1, rank: 1 });
    // Double clic sur « Bonne réponse » : aucun second point.
    expect(await service.correct(SESSION, 'anim', 1)).toBe(false);
    expect((await service.buildState(SESSION)).scores[0].points).toBe(1);

    expect(await service.next(SESSION, 'anim', 1)).toBe(true);
    state = await service.buildState(SESSION);
    expect(state.extract).toMatchObject({
      number: 2,
      phase: BlindTestPhase.CLOSED,
      blocked: [],
    });
  });

  it('mauvaise réponse : le joueur est bloqué et les buzzers rouvrent', async () => {
    const { service } = await startedOpen();
    await service.buzz(SESSION, 'ana', 1);
    expect(await service.wrong(SESSION, 'anim', 1)).toBe(true);
    const state = await service.buildState(SESSION);
    expect(state.extract).toMatchObject({
      phase: BlindTestPhase.OPEN,
      blocked: ['ana'],
      buzzedBy: null,
    });
    expect(await service.buzz(SESSION, 'ana', 1)).toBe(false);
    expect(await service.buzz(SESSION, 'ben', 1)).toBe(true);
  });

  it("tous bloqués : l'extrait se termine sans point", async () => {
    const { service } = await startedOpen();
    for (const id of ['ana', 'ben', 'chloe']) {
      await service.buzz(SESSION, id, 1);
      await service.wrong(SESSION, 'anim', 1);
    }
    const state = await service.buildState(SESSION);
    expect(state.extract?.phase).toBe(BlindTestPhase.ENDED);
    expect(state.extract?.outcome).toBe(ExtractOutcome.ALL_BLOCKED);
    expect(state.scores.every((s) => s.points === 0)).toBe(true);
  });

  it("passer l'extrait : sans point ; le joueur qui avait la main n'est pas bloqué à l'extrait suivant", async () => {
    const { service } = await startedOpen();
    await service.buzz(SESSION, 'ana', 1);
    await service.skip(SESSION, 'anim', 1);
    await service.next(SESSION, 'anim', 1);
    await service.open(SESSION, 'anim', 2);
    expect(await service.buzz(SESSION, 'ana', 2)).toBe(true);
    expect(
      (await service.buildState(SESSION)).scores.every((s) => s.points === 0),
    ).toBe(true);
  });

  it("n'accepte les décisions que de l'animateur, et ignore un extrait ou une phase périmés", async () => {
    const { service } = await startedOpen();
    await service.buzz(SESSION, 'ana', 1);
    await expect(service.correct(SESSION, 'ben', 1)).rejects.toThrow(
      /animateur/,
    );
    expect(await service.correct(SESSION, 'anim', 7)).toBe(false);
    expect(await service.next(SESSION, 'anim', 1)).toBe(false); // pas terminé
    expect(await service.open(SESSION, 'anim', 1)).toBe(false); // déjà ouvert
  });

  it('égalités dans le classement', async () => {
    const { service } = await startedOpen();
    await service.buzz(SESSION, 'ana', 1);
    await service.correct(SESSION, 'anim', 1);
    await service.next(SESSION, 'anim', 1);
    await service.open(SESSION, 'anim', 2);
    await service.buzz(SESSION, 'ben', 2);
    await service.correct(SESSION, 'anim', 2);
    const ranks = (await service.buildState(SESSION)).scores.map((s) => [
      s.playerId,
      s.rank,
    ]);
    expect(ranks).toEqual([
      ['ana', 1],
      ['ben', 1],
      ['chloe', 3],
    ]);
  });
});

describe('départs et animateur', () => {
  it('le joueur qui a la main part : les buzzers rouvrent pour les autres', async () => {
    const { service, players } = await startedOpen();
    await service.buzz(SESSION, 'ana', 1);
    players.find((p) => p.id === 'ana')!.leftAt = new Date();
    await service.handleDeparture(SESSION, 'ana', 'anim');
    const state = await service.buildState(SESSION);
    expect(state.extract).toMatchObject({
      phase: BlindTestPhase.OPEN,
      buzzedBy: null,
    });
    expect(await service.buzz(SESSION, 'ben', 1)).toBe(true);
  });

  it("l'animateur part : l'hôte en place le remplace et sort du classement", async () => {
    const { service, players } = await startedOpen();
    players.find((p) => p.id === 'anim')!.leftAt = new Date();
    const result = await service.handleDeparture(SESSION, 'anim', 'ben');
    expect(result.newAnimatorId).toBe('ben');
    const state = await service.buildState(SESSION);
    expect(state.animatorId).toBe('ben');
    expect(state.scores.map((s) => s.playerId)).toEqual(['ana', 'chloe']);
    expect(await service.buzz(SESSION, 'ben', 1)).toBe(false);
  });

  it("le nouvel animateur qui avait la main la perd, l'extrait reste en cours", async () => {
    const { service, players } = await startedOpen();
    await service.buzz(SESSION, 'ben', 1);
    players.find((p) => p.id === 'anim')!.leftAt = new Date();
    await service.handleDeparture(SESSION, 'anim', 'ben');
    const state = await service.buildState(SESSION);
    expect(state.extract?.phase).toBe(BlindTestPhase.OPEN);
    expect(state.extract?.buzzedBy).toBeNull();
  });

  it("un animateur déconnecté reste animateur, même si l'hôte change", async () => {
    const { service, players } = await startedOpen();
    players.find((p) => p.id === 'anim')!.socketId = null;
    expect((await service.buildState(SESSION)).animatorId).toBe('anim');
    await expect(service.correct(SESSION, 'ana', 1)).rejects.toThrow(
      /animateur/,
    );
    // Il revient : toujours animateur, avec ses commandes.
    players.find((p) => p.id === 'anim')!.socketId = 'sock-new';
    expect(await service.skip(SESSION, 'anim', 1)).toBe(true);
  });

  it("« Devenir animateur » : refusé si l'animateur est connecté, accepté s'il est déconnecté", async () => {
    const { service, players } = await startedOpen();
    await expect(service.becomeAnimator(SESSION, 'ana')).rejects.toThrow(
      /connecté/,
    );
    players.find((p) => p.id === 'anim')!.socketId = null;
    expect(await service.becomeAnimator(SESSION, 'ana')).toBe(true);
    const state = await service.buildState(SESSION);
    expect(state.animatorId).toBe('ana');
    // L'ancien animateur est maintenant un joueur du classement.
    expect(state.scores.map((s) => s.playerId)).toEqual([
      'anim',
      'ben',
      'chloe',
    ]);
    await expect(service.correct(SESSION, 'anim', 1)).rejects.toThrow(
      /animateur/,
    );
  });

  it('le classement final garde un joueur parti qui a des points, sans l’animateur', async () => {
    const { service, players } = await startedOpen();
    await service.buzz(SESSION, 'ben', 1);
    await service.correct(SESSION, 'anim', 1);
    players.find((p) => p.id === 'ben')!.leftAt = new Date();
    players.find((p) => p.id === 'chloe')!.leftAt = new Date();
    const final = await service.getFinalScores(SESSION);
    expect(final.map((s) => [s.playerId, s.points])).toEqual([
      ['ben', 1],
      ['ana', 0],
    ]);
  });
});

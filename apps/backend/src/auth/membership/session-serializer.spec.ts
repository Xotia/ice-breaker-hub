import { SessionSerializer } from './session-serializer';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('SessionSerializer', () => {
  it("exécute les tâches d'une même session une à une, dans l'ordre", async () => {
    const serializer = new SessionSerializer();
    const journal: string[] = [];
    const slow = serializer.run('S1', async () => {
      journal.push('début lente');
      await pause(20);
      journal.push('fin lente');
    });
    const fast = serializer.run('S1', () => {
      journal.push('rapide');
      return Promise.resolve();
    });
    await Promise.all([slow, fast]);
    expect(journal).toEqual(['début lente', 'fin lente', 'rapide']);
  });

  it('ne fait pas attendre une session derrière une autre', async () => {
    const serializer = new SessionSerializer();
    const journal: string[] = [];
    const slow = serializer.run('S1', async () => {
      await pause(30);
      journal.push('S1');
    });
    await serializer.run('S2', () => {
      journal.push('S2');
      return Promise.resolve();
    });
    await slow;
    expect(journal).toEqual(['S2', 'S1']);
  });

  it('une tâche qui échoue rejette son appel sans bloquer la suivante', async () => {
    const serializer = new SessionSerializer();
    const failing = serializer.run('S1', () =>
      Promise.reject(new Error('boum')),
    );
    const next = serializer.run('S1', () => Promise.resolve('suite'));
    await expect(failing).rejects.toThrow('boum');
    await expect(next).resolves.toBe('suite');
  });
});

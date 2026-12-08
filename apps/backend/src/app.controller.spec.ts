import { DataSource } from 'typeorm';
import { AppController } from './app.controller';

describe('AppController', () => {
  const controllerWith = (query: jest.Mock) =>
    new AppController({ query } as unknown as DataSource);

  it('répond ok quand la base répond', async () => {
    const controller = controllerWith(jest.fn().mockResolvedValue([]));
    await expect(controller.health()).resolves.toEqual({ status: 'ok' });
  });

  it('échoue quand la base ne répond pas', async () => {
    const controller = controllerWith(
      jest.fn().mockRejectedValue(new Error('base fermée')),
    );
    await expect(controller.health()).rejects.toThrow('base fermée');
  });
});

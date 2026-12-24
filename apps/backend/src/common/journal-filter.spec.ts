import {
  ArgumentsHost,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { JournalFilter } from './journal-filter';

let log: jest.SpyInstance;
let nestLog: jest.SpyInstance;

beforeEach(() => {
  log = jest.spyOn(console, 'log').mockImplementation();
  nestLog = jest.spyOn(Logger.prototype, 'error').mockImplementation();
});

afterEach(() => jest.restoreAllMocks());

/** Passe l'erreur au filtre et renvoie le code de réponse. */
function answer(exception: unknown): number | undefined {
  let sent: number | undefined;
  const res = {
    headersSent: false,
    status: (status: number) => {
      sent = status;
      return { json: () => undefined };
    },
  };
  const req = { method: 'POST', route: { path: '/sessions' }, params: {} };
  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    getArgByIndex: () => res,
  };
  const adapter = {
    isHeadersSent: () => false,
    reply: (_res: unknown, _body: unknown, status: number) => {
      sent = status;
    },
    end: () => undefined,
  };
  new JournalFilter(adapter as never).catch(
    exception,
    host as unknown as ArgumentsHost,
  );
  return sent;
}

describe('JournalFilter', () => {
  it('garde le code d’un corps illisible, sans rien écrire', () => {
    const error = Object.assign(new Error('request entity too large'), {
      statusCode: 413,
      body: 'Secretine',
    });
    expect(answer(error)).toBe(413);
    expect(log).not.toHaveBeenCalled();
    expect(nestLog).not.toHaveBeenCalled();
  });

  it('ne consigne pas un refus de l’appli', () => {
    expect(answer(new NotFoundException())).toBe(404);
    expect(log).not.toHaveBeenCalled();
  });

  it('consigne une HttpException 500', () => {
    expect(answer(new InternalServerErrorException('Code introuvable'))).toBe(
      500,
    );
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('erreur hub'));
  });
});

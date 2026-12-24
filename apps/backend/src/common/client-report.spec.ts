import { createServer, request, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import {
  createClientReportHandler,
  MAX_PER_ADDRESS,
  MAX_REPORT_BYTES,
  MAX_TOTAL,
  REPORT_PATH,
} from './client-report';

let server: Server;
let port: number;
let log: jest.SpyInstance;
let clock = Date.now();

const lines = () => log.mock.calls.map(([line]) => line as string);

beforeEach(async () => {
  log = jest.spyOn(console, 'log').mockImplementation();
  clock += 120_000;
  jest.spyOn(Date, 'now').mockReturnValue(clock);
  const handle = createClientReportHandler();
  server = createServer((req, res) =>
    handle(req, res, () => {
      res.writeHead(418);
      res.end();
    }),
  );
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
  jest.restoreAllMocks();
});

interface Options {
  address?: string;
  method?: string;
  path?: string;
  chunked?: boolean;
}

function send(body: string, options: Options = {}): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        port,
        host: '127.0.0.1',
        agent: false,
        method: options.method ?? 'POST',
        path: options.path ?? REPORT_PATH,
        headers: {
          'X-Forwarded-For': options.address ?? '10.1.2.3',
          ...(options.chunked
            ? {}
            : { 'Content-Length': Buffer.byteLength(body) }),
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

const report = (more: object = {}) =>
  JSON.stringify({
    type: 'error',
    jeu: 'spyfall',
    chemin: '/spyfall/session/ABCDE/game?code=ZZZZZ#cle=secret-de-la-cle',
    message: 'TypeError: rien à lire',
    pile: 'TypeError\n    at f (http://10.0.0.7:3000/assets/index-a.js:1:42)',
    navigateur: 'Mozilla/5.0 Chrome/140.0.0.0',
    ...more,
  });

describe('rapports du navigateur', () => {
  it('journalise sans query, fragment, clé ni adresse', async () => {
    expect(await send(report({ cookie: 'ice_breaker_acces=x' }))).toBe(204);
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toContain(
      'navigateur spyfall ABCDE error - TypeError: rien à lire | at f (/assets/index-a.js:1:42)',
    );
    expect(lines()[0]).toContain('chemin=/spyfall/session/ABCDE/game |');
    expect(lines()[0]).toContain('Chrome/140.0.0.0');
    expect(lines()[0]).not.toMatch(/ZZZZZ|secret|10\.0\.0\.7|10\.1\.2\.3|ice_/);
  });

  it('refuse un corps trop gros, annoncé ou non', async () => {
    const big = report({ message: 'x'.repeat(MAX_REPORT_BYTES) });
    expect(await send(big)).toBe(413);
    expect(await send(big, { chunked: true })).toBe(413);
    expect(await send(report())).toBe(204);
    expect(lines()).toHaveLength(1);
  });

  it('limite une rafale par adresse puis au total', async () => {
    const statuses = [];
    for (let i = 0; i < MAX_PER_ADDRESS + 3; i++) {
      statuses.push(await send(report()));
    }
    expect(statuses.filter((s) => s === 204)).toHaveLength(MAX_PER_ADDRESS);
    expect(statuses.at(-1)).toBe(429);
    for (let i = MAX_PER_ADDRESS; i < MAX_TOTAL; i++) {
      expect(await send(report(), { address: `a${i}` })).toBe(204);
    }
    expect(await send(report(), { address: 'neuve' })).toBe(429);
    expect(lines()).toHaveLength(MAX_TOTAL);
  });

  it('neutralise une fausse ligne de journal', async () => {
    const forged = '\n2026-12-24T00:00:00.000Z erreur hub - faux -\r\u2028';
    await send(
      report({
        message: `a${forged}`,
        chemin: `/x${forged}`,
        navigateur: `n${forged}`,
        pile: `at f${forged} (a.js:1:1)`,
        jeu: `hub${forged}`,
      }),
    );
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).not.toMatch(/[\n\r\u2028]/);
    expect(lines()[0]).toContain('navigateur inconnu');
  });

  it('écarte ce qui n’est pas un rapport et laisse passer le reste', async () => {
    for (const body of ['', '{', 'null', '[]', '{"type":"autre"}']) {
      expect(await send(body)).toBe(400);
    }
    expect(await send('', { method: 'GET' })).toBe(405);
    expect(await send('', { path: '/autre' })).toBe(418);
    expect(lines()).toEqual([]);
  });
});

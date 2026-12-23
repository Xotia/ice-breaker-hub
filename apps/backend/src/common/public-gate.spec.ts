import {
  createServer,
  IncomingHttpHeaders,
  IncomingMessage,
  request,
  Server,
} from 'node:http';
import { AddressInfo } from 'node:net';
import {
  createPublicGate,
  createSessionValue,
  EXCHANGE_PATH,
  MAX_FAILURES_PER_ADDRESS,
  MAX_FAILURES_TOTAL,
  SESSION_COOKIE,
  SESSION_SECONDS,
  startPublicGate,
} from './public-gate';

const KEY = 'a'.repeat(64);
const cookie = (value = createSessionValue(KEY)) =>
  `${SESSION_COOKIE}=${value}`;

describe('portail du port public', () => {
  let main: Server;
  let gate: Server;
  let port: number;
  let forwarded: string[];

  beforeEach(async () => {
    forwarded = [];
    main = createServer((req, res) => {
      forwarded.push(req.url ?? '');
      res.end('principal');
    });
    main.on('upgrade', (req: IncomingMessage, socket) => {
      forwarded.push(req.url ?? '');
      socket.end('HTTP/1.1 101 Switching Protocols\r\n\r\n');
    });
    gate = createPublicGate(main, KEY);
    await new Promise<void>((done) => gate.listen(0, '127.0.0.1', done));
    port = (gate.address() as AddressInfo).port;
  });

  afterEach((done) => {
    gate.closeAllConnections();
    gate.close(done);
  });

  function send(
    path: string,
    options: {
      method?: string;
      headers?: Record<string, string>;
      body?: string;
    } = {},
  ): Promise<{
    status: number;
    body: string;
    cookies: string[];
    headers: IncomingHttpHeaders;
  }> {
    return new Promise((resolve, reject) => {
      const req = request(
        { host: '127.0.0.1', port, path, agent: false, ...options },
        (res) => {
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () =>
            resolve({
              status: res.statusCode ?? 0,
              body,
              cookies: res.headers['set-cookie'] ?? [],
              headers: res.headers,
            }),
          );
        },
      );
      req.on('upgrade', (res, socket) => {
        socket.destroy();
        resolve({
          status: res.statusCode ?? 0,
          body: '',
          cookies: [],
          headers: res.headers,
        });
      });
      req.on('error', reject);
      req.end(options.body);
    });
  }

  const upgrade = (path: string, headers: Record<string, string> = {}) =>
    send(path, {
      headers: { Connection: 'Upgrade', Upgrade: 'websocket', ...headers },
    });

  const exchange = (body: string, address = '203.0.113.1') =>
    send(EXCHANGE_PATH, {
      method: 'POST',
      body,
      headers: { 'X-Forwarded-For': `198.51.100.9, ${address}` },
    });

  it.each([
    '/',
    '/spyfall?code=ABC',
    '/assets/index.js',
    '/api/spyfall/locations',
    '/sessions',
    '/socket.io/?EIO=4&transport=polling',
    '/when-i-dream/socket.io/?EIO=4&transport=polling',
    '/health/',
    '/health?x=1',
    '/HEALTH',
    '/%68ealth',
    '/health/../sessions',
    '//health',
    'http://hote/health',
    '/portail/cle/',
    '/portail/cle?x=1',
  ])('refuse %s sans session', async (path) => {
    expect((await send(path)).status).toBe(401);
    expect((await send(path, { method: 'POST' })).status).toBe(401);
    expect(forwarded).toEqual([]);
  });

  it('refuse les upgrades sans session, les accepte avec', async () => {
    for (const path of ['/socket.io/', '/when-i-dream/socket.io/', '/health']) {
      expect((await upgrade(path)).status).toBe(401);
    }
    expect(forwarded).toEqual([]);
    const ok = await upgrade('/socket.io/', { Cookie: cookie() });
    expect(ok.status).toBe(101);
    expect(forwarded).toEqual(['/socket.io/']);
  });

  it('borne le temps d’envoi d’une requête', () => {
    expect(gate.headersTimeout).toBe(10_000);
    expect(gate.requestTimeout).toBe(30_000);
  });

  it('transmet /health sans session, et tout le reste avec', async () => {
    expect((await send('/health')).status).toBe(200);
    const reply = await send('/sessions', {
      method: 'POST',
      headers: { Cookie: `autre=1; ${cookie()}` },
    });
    expect(reply.status).toBe(200);
    expect(forwarded).toEqual(['/health', '/sessions']);
  });

  it('montre le portail pour une page refusée', async () => {
    const reply = await send('/undercover?code=A', {
      headers: { Accept: 'text/html' },
    });
    expect(reply.status).toBe(401);
    expect(reply.body).toContain('/portail/cle');
    expect(reply.body).not.toContain(KEY);
  });

  it('refuse un cookie falsifié, expiré ou signé par une autre clé', async () => {
    const [expires, signature] = createSessionValue(KEY).split('.');
    const past = Date.now() - (SESSION_SECONDS + 60) * 1000;
    const bad = [
      `${Number(expires) + 1}.${signature}`,
      `${expires}.${signature.slice(0, -1)}`,
      `${expires}.${'A'.repeat(43)}`,
      createSessionValue(KEY, past),
      createSessionValue('b'.repeat(64)),
      '',
    ];
    for (const value of bad) {
      const reply = await send('/', { headers: { Cookie: cookie(value) } });
      expect(reply.status).toBe(401);
    }
    expect(forwarded).toEqual([]);
  });

  it.each(['/cards', '/CARDS/', '/sessions/abc/games', '/sessions/a/Games/1'])(
    'ne sert pas la route Faux-Culte %s, même avec la session',
    async (path) => {
      const reply = await send(path, { headers: { Cookie: cookie() } });
      expect(reply.status).toBe(404);
      expect(forwarded).toEqual([]);
    },
  );

  it.each(['http://hote/cards', '/cards#x', '/\\cards'])(
    'refuse l’adresse détournée %s, même avec la session',
    async (path) => {
      const reply = await send(path, { headers: { Cookie: cookie() } });
      expect(reply.status).toBe(401);
      expect(forwarded).toEqual([]);
    },
  );

  it('échange la bonne clé contre un cookie utilisable', async () => {
    const reply = await exchange(KEY);
    expect(reply.status).toBe(204);
    expect(reply.cookies[0]).toMatch(
      /^ice_breaker_acces=[^;]+; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    );
    const session = reply.cookies[0].split(';')[0];
    expect((await send('/', { headers: { Cookie: session } })).status).toBe(
      200,
    );
  });

  it('rend la clé à une session valide seulement, sans la transmettre', async () => {
    const past = Date.now() - (SESSION_SECONDS + 60) * 1000;
    for (const headers of [
      {},
      { Cookie: cookie(createSessionValue(KEY, past)) },
      { Cookie: cookie(createSessionValue('b'.repeat(64))) },
    ] as Record<string, string>[]) {
      const refused = await send(EXCHANGE_PATH, { headers });
      expect(refused.status).toBe(401);
      expect(refused.body).not.toContain(KEY);
    }
    const headers = { Cookie: cookie(), Origin: 'https://autre.example' };
    const reply = await send(EXCHANGE_PATH, { headers });
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual({ cle: KEY });
    expect(reply.headers['cache-control']).toBe('no-store');
    expect(Object.keys(reply.headers).join()).not.toContain('access-control');
    expect(
      (await send(EXCHANGE_PATH, { method: 'HEAD', headers })).status,
    ).toBe(401);
    expect(forwarded).toEqual([]);
  });

  it('refuse une mauvaise clé et un corps trop gros', async () => {
    for (const body of ['', 'b'.repeat(64), KEY.slice(1), `${KEY}a`]) {
      const reply = await exchange(body);
      expect(reply.status).toBe(401);
      expect(reply.cookies).toEqual([]);
    }
    expect((await exchange('x'.repeat(5000))).status).toBe(413);
  });

  it('limite les essais par adresse, sans toucher aux joueurs entrés', async () => {
    for (let i = 0; i < MAX_FAILURES_PER_ADDRESS; i += 1) {
      expect((await exchange('faux')).status).toBe(401);
    }
    expect((await exchange(KEY)).status).toBe(429);
    expect((await exchange(KEY, '203.0.113.2')).status).toBe(204);
    expect((await send('/', { headers: { Cookie: cookie() } })).status).toBe(
      200,
    );
  });

  it('limite le total sans fermer la porte à une nouvelle adresse', async () => {
    for (let i = 0; i < MAX_FAILURES_TOTAL; i += 1) {
      await exchange('faux', `192.0.2.${i}`);
    }
    expect((await exchange('faux', '192.0.2.0')).status).toBe(429);
    expect((await exchange(KEY, '203.0.113.50')).status).toBe(204);
  });
});

describe('ouverture du port public', () => {
  let errors: jest.SpyInstance;
  beforeEach(() => {
    errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => errors.mockRestore());

  it('reste fermé sans clé', () => {
    expect(startPublicGate(createServer(), {})).toBeUndefined();
    expect(
      startPublicGate(createServer(), { PUBLIC_ACCESS_KEY: '' }),
    ).toBeUndefined();
    expect(errors).not.toHaveBeenCalled();
  });

  it('reste fermé, avec un message sans la clé, si elle est trop courte', () => {
    const short = 'secret-trop-court';
    expect(
      startPublicGate(createServer(), { PUBLIC_ACCESS_KEY: short }),
    ).toBeUndefined();
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('trop courte'));
    expect(errors).not.toHaveBeenCalledWith(expect.stringContaining(short));
  });
});

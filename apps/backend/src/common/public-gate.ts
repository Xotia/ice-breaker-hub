import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  createServer,
  IncomingMessage,
  Server,
  ServerResponse,
} from 'node:http';
import { Duplex } from 'node:stream';
import { PORTAL_PAGE } from './portal-page';

/**
 * Portail du port public (celui que vise Tailscale Funnel). Un second serveur
 * http, dans le même processus : il contrôle la session de chaque requête et de
 * chaque upgrade, puis la confie au serveur principal. Aucune liste de routes à
 * tenir : tout ce qui n'est pas listé ici exige la session.
 *
 * Public ou local, c'est le port d'arrivée qui le dit, jamais un en-tête.
 */

export const SESSION_COOKIE = 'ice_breaker_acces';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const EXCHANGE_PATH = '/portail/cle';
export const MIN_KEY_LENGTH = 32;
export const MAX_FAILURES_PER_ADDRESS = 10;
export const MAX_FAILURES_TOTAL = 100;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY_BYTES = 1024;

/** Routes HTTP de Faux-Culte (en standby) : jamais servies au public. */
const HIDDEN_PATHS = /^\/(cards|sessions\/[^/]+\/games)(\/|$)/i;

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** Comparaison à temps constant, quelles que soient les longueurs. */
const sameSecret = (a: string, b: string) =>
  timingSafeEqual(sha256(a), sha256(b));

const sign = (key: string, expires: number) =>
  createHmac('sha256', key)
    .update(`ice-breaker-session:${expires}`)
    .digest('base64url');

export function createSessionValue(key: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  return `${expires}.${sign(key, expires)}`;
}

export function isValidSession(
  cookieHeader: string | undefined,
  key: string,
  now = Date.now(),
): boolean {
  return (cookieHeader ?? '').split(';').some((part) => {
    const [name, value = ''] = part.trim().split('=');
    if (name !== SESSION_COOKIE) return false;
    const match = /^(\d{1,12})\.([\w-]{43})$/.exec(value);
    if (!match) return false;
    const expires = Number(match[1]);
    return expires * 1000 > now && sameSecret(match[2], sign(key, expires));
  });
}

/** Une adresse qu'Express pourrait lire autrement que le portail est refusée. */
const isPlainPath = (url: string) => url.startsWith('/') && !/[#\\]/.test(url);

/**
 * Essais manqués, sur une fenêtre fixe. Seul l'échange de clé est limité : les
 * joueurs déjà entrés ne passent jamais par là. Au-delà du total, une adresse
 * sans échec peut encore entrer avec la bonne clé.
 */
function createLimiter() {
  const failures = new Map<string, number>();
  let total = 0;
  let windowStart = Date.now();
  const roll = () => {
    if (Date.now() - windowStart < FAILURE_WINDOW_MS) return;
    failures.clear();
    total = 0;
    windowStart = Date.now();
  };
  return {
    isBlocked(address: string): boolean {
      roll();
      const own = failures.get(address) ?? 0;
      return (
        own >= MAX_FAILURES_PER_ADDRESS ||
        (total >= MAX_FAILURES_TOTAL && own > 0)
      );
    },
    fail(address: string): void {
      total += 1;
      if (failures.size < 10_000 || failures.has(address)) {
        failures.set(address, (failures.get(address) ?? 0) + 1);
      }
    },
  };
}

/** Derrière Funnel, l'adresse du joueur est la dernière de `X-Forwarded-For`. */
export function clientAddress(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for']?.toString().split(',').pop();
  return forwarded?.trim() || req.socket.remoteAddress || '';
}

function reply(
  res: ServerResponse,
  status: number,
  body = '',
  headers: Record<string, string> = {},
): void {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  res.end(body);
}

export function createPublicGate(mainServer: Server, key: string): Server {
  const limiter = createLimiter();

  function exchange(req: IncomingMessage, res: ServerResponse): void {
    const address = clientAddress(req);
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) {
        chunks.push(chunk);
      } else if (!res.headersSent) {
        reply(res, 413, '', { Connection: 'close' });
      }
    });
    req.on('end', () => {
      if (res.headersSent) return;
      // Contrôle à la réception complète : des envois simultanés comptent.
      if (limiter.isBlocked(address)) {
        reply(res, 429);
      } else if (!sameSecret(Buffer.concat(chunks).toString('utf8'), key)) {
        limiter.fail(address);
        reply(res, 401);
      } else {
        reply(res, 204, '', {
          'Set-Cookie': `${SESSION_COOKIE}=${createSessionValue(key)}; Max-Age=${SESSION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`,
        });
      }
    });
  }

  // Envoi d'une requête borné dans le temps ; le long-polling attend sa réponse,
  // il n'est pas concerné.
  const limits = {
    headersTimeout: 10_000,
    requestTimeout: 30_000,
    connectionsCheckingInterval: 5_000,
  };
  const server = createServer(limits, (req, res) => {
    const url = req.url ?? '';
    const method = req.method ?? '';
    if (url === '/health' && (method === 'GET' || method === 'HEAD')) {
      mainServer.emit('request', req, res);
    } else if (url === EXCHANGE_PATH && method === 'POST') {
      exchange(req, res);
    } else if (url === EXCHANGE_PATH) {
      // Pour le lien d'invitation : la clé, à une session ouverte seulement.
      // Jamais transmis au serveur principal, sans CORS ni journal.
      if (method === 'GET' && isValidSession(req.headers.cookie, key)) {
        reply(res, 200, JSON.stringify({ cle: key }), {
          'Content-Type': 'application/json',
        });
      } else {
        reply(res, 401);
      }
    } else if (!isPlainPath(url) || !isValidSession(req.headers.cookie, key)) {
      // Le portail tient lieu de refus : l'adresse demandée (et son `#cle`)
      // reste dans la barre, il la rechargera une fois la session ouverte.
      if (method === 'GET' && req.headers.accept?.includes('text/html')) {
        reply(res, 401, PORTAL_PAGE, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "frame-ancestors 'none'",
        });
      } else {
        reply(res, 401);
      }
    } else if (HIDDEN_PATHS.test(url.split('?')[0])) {
      reply(res, 404);
    } else {
      mainServer.emit('request', req, res);
    }
  });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (isPlainPath(req.url ?? '') && isValidSession(req.headers.cookie, key)) {
      mainServer.emit('upgrade', req, socket, head);
      return;
    }
    socket.on('error', () => socket.destroy());
    socket.once('finish', () => socket.destroy());
    socket.end(
      'HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n',
    );
  });

  return server;
}

/**
 * Ouvre le port public si une clé assez longue est définie. Sinon, ou si le
 * port est pris, l'appli continue sur son seul port local.
 */
export function startPublicGate(
  mainServer: Server,
  env: NodeJS.ProcessEnv = process.env,
): Server | undefined {
  const key = env.PUBLIC_ACCESS_KEY;
  if (!key) return undefined;
  if (key.length < MIN_KEY_LENGTH) {
    console.error(
      `PUBLIC_ACCESS_KEY trop courte (${MIN_KEY_LENGTH} caractères au moins) : port public non ouvert.`,
    );
    return undefined;
  }
  const port = Number(env.PUBLIC_PORT) || 3001;
  const server = createPublicGate(mainServer, key);
  server.on('error', (error) =>
    console.error(`Port public ${port} non ouvert : ${error.message}`),
  );
  server.listen(port, () => console.log(`Port public ouvert sur ${port}.`));
  return server;
}

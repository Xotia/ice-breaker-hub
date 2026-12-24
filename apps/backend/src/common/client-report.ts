import type { IncomingMessage, ServerResponse } from 'node:http';
import { journal, oneLine, safeMessage, safeStack } from './journal';
import { clientAddress } from './public-gate';

/**
 * Point d'entrée des erreurs du navigateur. Sur le port public, il est derrière
 * le portail comme le reste. Tout ce qui arrive est tenu pour hostile : corps
 * borné, champs tronqués, une seule ligne, débit limité, rien n'est renvoyé.
 */

export const REPORT_PATH = '/journal/navigateur';
export const MAX_REPORT_BYTES = 4096;
export const MAX_PER_ADDRESS = 10;
export const MAX_TOTAL = 60;
const WINDOW_MS = 60_000;

const GAMES = [
  'hub',
  'when-i-dream',
  'spyfall',
  'undercover',
  'rank-king',
  'blind-test',
  'tout-pile',
  'times-up',
  'qui-suis-je',
  'famille-en-or',
  'fauxculte',
  'devine-tete',
];
const TYPES = ['error', 'rejet', 'rendu'];

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** La ligne à journaliser, ou `null` si le corps n'est pas un rapport. */
export function parseReport(body: string) {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const report = data as Record<string, unknown>;
  const type = text(report.type);
  if (!TYPES.includes(type)) return null;
  const path = text(report.chemin).split(/[?#]/)[0];
  const session = /\/session\/([A-Za-z0-9]{1,8})(\/|$)/.exec(path);
  const stack = safeStack(text(report.pile).slice(0, 1500));
  const detail = [
    safeMessage(text(report.message).slice(0, 300)),
    stack && `| ${stack}`,
    `| chemin=${oneLine(path.replace(/\s/g, ''), 100)}`,
    `| navigateur=${oneLine(text(report.navigateur), 200)}`,
  ]
    .filter(Boolean)
    .join(' ');
  return {
    level: 'navigateur' as const,
    game: GAMES.includes(text(report.jeu)) ? text(report.jeu) : 'inconnu',
    code: session?.[1],
    event: type,
    detail,
  };
}

export function createClientReportHandler() {
  // Seuls les rapports acceptés sont comptés : jamais plus de `MAX_TOTAL` adresses.
  const accepted = new Map<string, number>();
  let total = 0;
  let windowStart = Date.now();

  function isFull(address: string): boolean {
    if (Date.now() - windowStart >= WINDOW_MS) {
      accepted.clear();
      total = 0;
      windowStart = Date.now();
    }
    return (
      total >= MAX_TOTAL || (accepted.get(address) ?? 0) >= MAX_PER_ADDRESS
    );
  }

  return function handle(
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    if ((req.url ?? '').split('?')[0] !== REPORT_PATH) {
      next();
      return;
    }
    const reply = (status: number, close = false) => {
      if (res.headersSent) return;
      res.writeHead(status, {
        'Cache-Control': 'no-store',
        ...(close ? { Connection: 'close' } : {}),
      });
      res.end();
    };
    req.on('error', () => undefined);
    const address = clientAddress(req);
    // Refus avant de lire le corps : il est jeté, jamais gardé en mémoire.
    const refusal =
      req.method !== 'POST'
        ? 405
        : Number(req.headers['content-length']) > MAX_REPORT_BYTES
          ? 413
          : isFull(address)
            ? 429
            : 0;
    if (refusal) {
      reply(refusal, true);
      req.resume();
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_REPORT_BYTES) {
        chunks.push(chunk);
      } else {
        chunks.length = 0;
        reply(413, true);
      }
    });
    req.on('end', () => {
      if (res.headersSent) return;
      // Recompté à la réception complète : des envois simultanés comptent.
      if (isFull(address)) {
        reply(429);
        return;
      }
      total += 1;
      accepted.set(address, (accepted.get(address) ?? 0) + 1);
      const entry = parseReport(Buffer.concat(chunks).toString('utf8'));
      if (entry) journal(entry);
      reply(entry ? 204 : 400);
    });
  };
}

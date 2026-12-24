import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Journal des parties et des pannes : une ligne par entrée, sur la sortie
 * standard (`docker compose logs`) et, si `JOURNAL_DIR` est défini, dans un
 * fichier à rotation qui survit aux redéploiements.
 *
 * Jamais de pseudo, de rôle, de mot, de lieu, de thème, de clé d'accès, de
 * cookie, d'en-tête ni d'adresse IP. D'un objet d'erreur, seuls le type, le
 * message nettoyé et les lignes de la pile sont lus (jamais la requête SQL ni
 * ses paramètres, que TypeORM y accroche).
 */

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_FILES = 5;
/** Lignes acceptées par minute et par niveau : une rafale ne vide pas le journal. */
export const MAX_LINES_PER_MINUTE = {
  info: 600,
  refus: 60,
  erreur: 120,
  navigateur: 60,
} as const;

export interface JournalEntry {
  level: keyof typeof MAX_LINES_PER_MINUTE;
  game: string;
  code?: string;
  event: string;
  playerId?: string;
  /** Erreur interceptée : type, message nettoyé et pile. */
  error?: unknown;
  /** Texte déjà nettoyé par l'appelant (`safeMessage`, `safeStack`). */
  detail?: string;
}

const UNPRINTABLE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g;

/** Une seule ligne, sans caractère de contrôle, bornée. */
export function oneLine(text: string, max: number): string {
  return text.replace(UNPRINTABLE, ' ').slice(0, max);
}

/** Retire l'origine (nom d'hôte, adresse IP), la query et le fragment. */
function stripUrls(text: string): string {
  return text
    .replace(/\b(?:https?|wss?):\/\/[^/\s)'"]*/gi, '')
    .replace(/[?#][^\s:)'"]*/g, '');
}

/**
 * Message d'une erreur inattendue, qui peut citer une saisie : tout ce qui est
 * entre guillemets ou dans un objet est masqué, comme les jetons et les IP.
 */
export function safeMessage(message: string): string {
  let text = stripUrls(oneLine(message, 2000));
  const object = text.search(/[{[]/);
  if (object >= 0) text = `${text.slice(0, object)}…`;
  // Du premier guillemet au dernier : un guillemet dans la saisie ne la découvre pas.
  const quotes = [...text.matchAll(/["'`«»‘’“”]/g)];
  if (quotes.length > 0) {
    const last = quotes.length > 1 ? quotes.at(-1)!.index + 1 : text.length;
    text = `${text.slice(0, quotes[0].index)}…${text.slice(last)}`;
  }
  return text
    .replace(
      /\b\d{1,3}(?:\.\d{1,3}){3}\b|\b(?:[\da-f]{0,4}:){3,}[\da-f]{0,4}/gi,
      '…',
    )
    .replace(/[\w-]{24,}/g, '…')
    .slice(0, 300);
}

/** Les seules lignes d'appel de la pile (le message qui la précède est écarté). */
export function safeStack(stack: string): string {
  return stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^at |@/.test(line) && /:\d+:\d+\)?$/.test(line))
    .slice(0, 12)
    .map((line) => oneLine(stripUrls(line), 200))
    .join(' | ');
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return `valeur levée (${typeof error})`;
  // Un SyntaxError (JSON) recopie un morceau de ce qui était lu.
  const message =
    error.name === 'SyntaxError' ? '(masqué)' : safeMessage(error.message);
  const stack = safeStack((error.stack ?? '').replace(error.message, ''));
  return `${safeMessage(error.name)}: ${message}${stack ? ` | ${stack}` : ''}`;
}

const code = (value?: string) =>
  value && /^[A-Za-z0-9]{1,8}$/.test(value) ? value : '-';
const shortId = (value?: string) =>
  value && /^[\da-f-]{8}/i.test(value) ? value.slice(0, 8) : '-';

export function formatEntry(entry: JournalEntry, now = new Date()): string {
  const parts = [
    now.toISOString(),
    entry.level,
    entry.game,
    code(entry.code),
    oneLine(entry.event, 40),
    shortId(entry.playerId),
  ];
  if (entry.error !== undefined) parts.push(describe(entry.error));
  if (entry.detail) parts.push(oneLine(entry.detail, 3000));
  return parts.join(' ');
}

let windowStart = 0;
const counts = new Map<string, number>();

function allowed(level: JournalEntry['level'], now: number): boolean {
  if (now - windowStart >= 60_000) {
    windowStart = now;
    counts.clear();
  }
  const count = (counts.get(level) ?? 0) + 1;
  counts.set(level, count);
  return count <= MAX_LINES_PER_MINUTE[level];
}

let warned = false;

/** `journal.log`, puis `journal.1.log` (plus récent) à `journal.4.log`. */
function writeToFile(dir: string, line: string): void {
  const file = (rank: number) =>
    join(dir, rank === 0 ? 'journal.log' : `journal.${rank}.log`);
  try {
    mkdirSync(dir, { recursive: true });
    const size = statSync(file(0), { throwIfNoEntry: false })?.size ?? 0;
    if (size > 0 && size + Buffer.byteLength(line) + 1 > MAX_FILE_BYTES) {
      for (let rank = MAX_FILES - 2; rank >= 0; rank--) {
        if (statSync(file(rank), { throwIfNoEntry: false })) {
          renameSync(file(rank), file(rank + 1));
        }
      }
    }
    appendFileSync(file(0), `${line}\n`);
  } catch (error) {
    // Dossier absent ou non inscriptible : l'appli continue sans fichier.
    if (!warned) {
      warned = true;
      console.error(
        `Journal sur disque indisponible (${(error as NodeJS.ErrnoException).code ?? 'erreur'}).`,
      );
    }
  }
}

/** N'échoue jamais : le journal ne doit pas ajouter de panne. */
export function journal(entry: JournalEntry): void {
  try {
    if (!allowed(entry.level, Date.now())) return;
    const line = formatEntry(entry);
    console.log(line);
    const dir = process.env.JOURNAL_DIR;
    if (dir) writeToFile(dir, line);
  } catch {
    /* rien */
  }
}

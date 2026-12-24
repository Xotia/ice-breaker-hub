import { BadRequestException } from '@nestjs/common';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { logGameError } from '../auth/membership/game-log';
import { SessionSerializer } from '../auth/membership/session-serializer';
import { SpyfallGateway } from '../games/spyfall/game/spyfall.gateway';
import {
  formatEntry,
  journal,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_LINES_PER_MINUTE,
  safeMessage,
} from './journal';

jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

let log: jest.SpyInstance;
let dir: string;
let clock = Date.now();

const lines = () => log.mock.calls.map(([line]) => line as string);

beforeEach(() => {
  log = jest.spyOn(console, 'log').mockImplementation();
  dir = mkdtempSync(join(tmpdir(), 'journal-'));
  // Une nouvelle fenêtre de débit à chaque test.
  clock += 120_000;
  jest.spyOn(Date, 'now').mockReturnValue(clock);
});

afterEach(() => {
  delete process.env.JOURNAL_DIR;
  jest.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('journal', () => {
  it('écrit une ligne sur la sortie, sans fichier par défaut', () => {
    journal({
      level: 'info',
      game: 'spyfall',
      code: 'ABCDE',
      event: 'manche',
      playerId: '1234abcd-0000',
    });
    expect(lines()[0]).toMatch(/^\S+Z info spyfall ABCDE manche 1234abcd$/);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('tient une saisie hostile sur une seule ligne, sans la recopier en entête', () => {
    const line = formatEntry({
      level: 'info',
      game: 'spyfall',
      code: 'AB\nfaux',
      event: 'join\r\n2026 erreur\u2028',
      playerId: 'Secretine',
      detail: 'a\nb\u001b[31m',
    });
    // eslint-disable-next-line no-control-regex
    expect(line).not.toMatch(/[\n\r\u001b\u2028]/);
    expect(line).not.toContain('Secretine');
    expect(line).not.toContain('faux');
  });

  it.each([
    ['Unexpected "Secretine" here', 'Secretine'],
    ['mot «Pingouin» refusé', 'Pingouin'],
    ['value "a"Pingouin"b" is wrong', 'Pingouin'],
    ['unbalanced "Pingouin', 'Pingouin'],
    ['matching: { "pseudo": "Secretine" }', 'Secretine'],
    ['GET http://10.0.0.7:3000/x?code=ABCDE#cle=abc', '10.0.0.7'],
    ['GET /x?code=ZZZZZ#cle=abc', 'ZZZZZ'],
    ['from 192.168.1.20 refused', '192.168.1.20'],
    ['key cle-des-tests-e2e-0123456789abcdef', '0123456789'],
  ])('masque ce que cite « %s »', (message, secret) => {
    expect(safeMessage(message)).not.toContain(secret);
  });

  it("garde le type et la pile d'une erreur inattendue, jamais la requête SQL", () => {
    const error = Object.assign(new TypeError('lecture de "Secretine"'), {
      query: 'SELECT * FROM player WHERE pseudo = ?',
      parameters: ['Secretine'],
    });
    logGameError('undercover', 'ABCDE', 'cast-vote', '1234abcd', error);
    expect(lines()[0]).toContain(
      'erreur undercover ABCDE cast-vote 1234abcd TypeError: lecture de …',
    );
    expect(lines()[0]).toContain('journal.spec.ts:');
    expect(lines()[0]).not.toMatch(/Secretine|SELECT|\n/);
  });

  it('écrit un refus normal sur une ligne courte, sans pile', () => {
    logGameError(
      'spyfall',
      'ABCDE',
      'start-game',
      '1234abcd',
      new BadRequestException("Le chrono se règle en salle d'attente"),
    );
    expect(lines()[0]).toMatch(
      /refus spyfall ABCDE start-game 1234abcd Le chrono se règle en salle d'attente$/,
    );
  });

  it('plafonne le débit par niveau', () => {
    for (let i = 0; i < MAX_LINES_PER_MINUTE.refus + 20; i++) {
      journal({ level: 'refus', game: 'spyfall', event: 'x' });
    }
    journal({ level: 'erreur', game: 'spyfall', event: 'x' });
    expect(lines()).toHaveLength(MAX_LINES_PER_MINUTE.refus + 1);
  });

  it(`tourne : ${MAX_FILES} fichiers au plus, de taille bornée`, () => {
    process.env.JOURNAL_DIR = dir;
    const full = 'x'.repeat(MAX_FILE_BYTES - 10);
    for (let rank = 0; rank < MAX_FILES; rank++) {
      writeFileSync(join(dir, 'journal.log'), `${rank}${full}`);
      journal({ level: 'info', game: 'hub', event: `tour-${rank}` });
    }
    expect(readdirSync(dir).sort()).toEqual([
      'journal.1.log',
      'journal.2.log',
      'journal.3.log',
      'journal.4.log',
      'journal.log',
    ]);
    expect(readFileSync(join(dir, 'journal.log'), 'utf8')).toContain('tour-4');
    expect(readFileSync(join(dir, 'journal.1.log'), 'utf8')[0]).toBe('4');
    for (const file of readdirSync(dir)) {
      expect(statSync(join(dir, file)).size).toBeLessThanOrEqual(
        MAX_FILE_BYTES,
      );
    }
  });

  it('continue sans fichier si le dossier est inutilisable', () => {
    const error = jest.spyOn(console, 'error').mockImplementation();
    writeFileSync(join(dir, 'pris'), '');
    process.env.JOURNAL_DIR = join(dir, 'pris', 'sous');
    expect(() => {
      journal({ level: 'info', game: 'hub', event: 'a' });
      journal({ level: 'info', game: 'hub', event: 'b' });
    }).not.toThrow();
    expect(lines()).toHaveLength(2);
    expect(error.mock.calls.length).toBeLessThanOrEqual(1);
    expect(existsSync(process.env.JOURNAL_DIR)).toBe(false);
  });

  it("consigne l'erreur avalée par un gestionnaire de jeu", async () => {
    const gateway = new SpyfallGateway(
      {} as never,
      {} as never,
      {
        findOne: () => Promise.reject(new TypeError('base indisponible')),
      } as never,
      {} as never,
      new SessionSerializer(),
    );
    const client = { id: 's', data: {}, emit: jest.fn() };
    await gateway.handleJoin(client as never, {
      sessionId: 'ABCDE',
      playerId: '1234abcd-ef',
    });
    expect(lines()[0]).toContain(
      'erreur spyfall ABCDE join-session - TypeError: base indisponible',
    );
    expect(client.emit).toHaveBeenCalled();
  });
});

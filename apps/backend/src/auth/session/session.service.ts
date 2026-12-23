import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from '../entities/session.entity';
import type { GameId } from './session-game';

/** Alphabet alphanumérique excluant les caractères visuellement ambigus (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const MAX_CREATE_ATTEMPTS = 5;

/** Génère un code de session lisible (5 caractères, alphabet sans ambiguïté). */
function generateSessionCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/** Détecte une violation de contrainte d'unicité/clé primaire (collision de code). */
function isUniqueConstraintViolation(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  if (code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || code === 'SQLITE_CONSTRAINT') {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(message);
}

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  async create(game: GameId | null = null): Promise<Session> {
    for (let attempt = 1; attempt <= MAX_CREATE_ATTEMPTS; attempt++) {
      const session = this.sessionRepository.create({
        id: generateSessionCode(),
        game,
      });
      try {
        return await this.sessionRepository.save(session);
      } catch (error) {
        if (
          !isUniqueConstraintViolation(error) ||
          attempt === MAX_CREATE_ATTEMPTS
        ) {
          if (isUniqueConstraintViolation(error)) {
            throw new InternalServerErrorException(
              'Impossible de générer un code de session unique.',
            );
          }
          throw error;
        }
        // Collision de code : on retente avec un nouveau code généré.
      }
    }
    throw new InternalServerErrorException(
      'Impossible de générer un code de session unique.',
    );
  }

  findOne(id: string): Promise<Session | null> {
    return this.sessionRepository.findOne({
      where: { id },
      relations: ['players', 'games'],
    });
  }

  async setHost(sessionId: string, hostPlayerId: string | null): Promise<void> {
    await this.sessionRepository.update(sessionId, {
      hostPlayerId: hostPlayerId as string,
    });
  }

  async markEnded(sessionId: string): Promise<void> {
    await this.sessionRepository.update(sessionId, { endedAt: new Date() });
  }

  async updateConfig(sessionId: string, nbCards: number): Promise<void> {
    await this.sessionRepository.update(sessionId, { nbCards });
  }
}

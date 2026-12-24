import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { STATUS_CODES } from 'node:http';
import type { Request, Response } from 'express';
import { journal } from './journal';

/**
 * Panne inattendue d'une route HTTP. Le filtre par défaut de Nest écrirait
 * l'objet d'erreur entier : celui de TypeORM porte la requête SQL et ses
 * paramètres (pseudo compris).
 */
@Catch()
export class JournalFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      // Un refus de l'appli ne laisse pas de trace, une panne déclarée si.
      if (exception.getStatus() >= 500) this.note(exception, host);
      super.catch(exception, host);
      return;
    }
    const status = (exception as { statusCode?: number } | null)?.statusCode;
    if (status && status < 500) {
      // Requête illisible (body-parser). Pas de `super.catch` : il écrirait
      // l'erreur, qui porte le corps reçu.
      if (!res.headersSent) {
        res
          .status(status)
          .json({ statusCode: status, message: STATUS_CODES[status] });
      }
      return;
    }
    this.note(exception, host);
    if (!res.headersSent) {
      res
        .status(500)
        .json({ statusCode: 500, message: 'Internal server error' });
    }
  }

  private note(exception: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    const route = (req.route as { path?: string } | undefined)?.path;
    journal({
      level: 'erreur',
      game: 'hub',
      code: String(req.params?.sessionId ?? req.params?.id ?? ''),
      // La route déclarée, jamais l'adresse demandée.
      event: `${req.method} ${route ?? ''}`,
      error: exception,
    });
  }
}

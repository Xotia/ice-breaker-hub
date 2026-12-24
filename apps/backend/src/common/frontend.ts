import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { NextFunction, Request, Response } from 'express';

const FRONTEND_DIR = join(__dirname, '..', '..', '..', 'frontend', 'dist');
const SERVER_PATHS =
  /^\/(api|sessions|cards|health|socket\.io|when-i-dream)(\/|$)/;

/**
 * Sert le front compilé sur le même port que l'API. Les adresses de pages
 * (`/undercover/session/…`) renvoient `index.html`, le routage se fait dans le
 * navigateur. Sans front compilé (développement), Vite s'en charge.
 */
export function serveFrontend(app: NestExpressApplication): void {
  const indexFile = join(FRONTEND_DIR, 'index.html');
  if (!existsSync(indexFile)) {
    return;
  }
  app.useStaticAssets(FRONTEND_DIR, { index: false });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPage =
      req.method === 'GET' &&
      !SERVER_PATHS.test(req.path) &&
      req.accepts('html') !== false &&
      !req.path.startsWith('/assets/');
    if (!isPage) {
      next();
      return;
    }
    // Jamais en cache : un téléphone doit voir la dernière version déployée.
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: FRONTEND_DIR });
  });
}

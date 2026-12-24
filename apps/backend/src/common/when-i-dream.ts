import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { NextFunction, Request, Response } from 'express';
import { journal } from './journal';

const BASE = '/when-i-dream';
const WEB_DIR = join(
  __dirname,
  '..',
  '..',
  '..',
  'when-i-dream',
  'web',
  'dist',
);

/**
 * Branche When I Dream dans le processus du hub : ses sockets sur
 * `/when-i-dream/socket.io` et son front compilé sous `/when-i-dream/`.
 * À appeler avant `serveFrontend`.
 *
 * Le serveur du jeu est un module ESM, chargé par un vrai `import()` dynamique
 * (le backend est compilé en CommonJS, un `require` échouerait).
 */
export async function serveWhenIDream(
  app: NestExpressApplication,
): Promise<void> {
  const { attachWhenIDream } = await import('@when-i-dream/server');
  attachWhenIDream(app.getHttpServer(), (entry) =>
    journal({ ...entry, game: 'when-i-dream' }),
  );

  const indexFile = join(WEB_DIR, 'index.html');
  if (!existsSync(indexFile)) {
    return;
  }
  app.useStaticAssets(WEB_DIR, { prefix: `${BASE}/`, index: false });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || !req.path.startsWith(BASE)) {
      next();
      return;
    }
    if (req.path === BASE) {
      // Les ressources du front sont résolues par rapport à `/when-i-dream/`.
      res.redirect(301, `${BASE}/`);
      return;
    }
    const isPage =
      req.path.startsWith(`${BASE}/`) &&
      !req.path.startsWith(`${BASE}/socket.io`) &&
      !req.path.startsWith(`${BASE}/assets/`) &&
      req.accepts('html') !== false;
    if (!isPage) {
      next();
      return;
    }
    // Jamais en cache : un téléphone doit voir la dernière version déployée.
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: WEB_DIR });
  });
}

import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { createClientReportHandler } from './common/client-report';
import { getAllowedOrigins } from './common/cors';
import { serveFrontend } from './common/frontend';
import { journal } from './common/journal';
import { JournalFilter } from './common/journal-filter';
import { startPublicGate } from './common/public-gate';
import { serveWhenIDream } from './common/when-i-dream';

// Dernier filet : un rejet oublié arrêterait sinon tous les jeux.
process.on('unhandledRejection', (error) => {
  journal({ level: 'erreur', game: 'hub', event: 'rejet-non-gere', error });
});
// Consigne la panne fatale sans changer son effet : le processus s'arrête.
process.on('uncaughtExceptionMonitor', (error) => {
  journal({ level: 'erreur', game: 'hub', event: 'arret', error });
});

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({ origin: getAllowedOrigins() });
  // Avant l'analyseur de corps d'Express (posé à l'écoute) : la borne de taille
  // du rapport s'applique avant toute lecture.
  app.use(createClientReportHandler());
  app.useGlobalFilters(new JournalFilter(app.getHttpAdapter()));
  journal({ level: 'info', game: 'hub', event: 'demarrage' });
  // Avant le front du hub : ses chemins /when-i-dream sont exclus de son repli.
  await serveWhenIDream(app);
  serveFrontend(app);
  await app.listen(Number(process.env.PORT) || 3000);
  startPublicGate(app.getHttpServer());
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { getAllowedOrigins } from './common/cors';
import { serveFrontend } from './common/frontend';
import { serveWhenIDream } from './common/when-i-dream';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({ origin: getAllowedOrigins() });
  // Avant le front du hub : ses chemins /when-i-dream sont exclus de son repli.
  await serveWhenIDream(app);
  serveFrontend(app);
  await app.listen(Number(process.env.PORT) || 3000);
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

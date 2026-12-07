import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getAllowedOrigins } from './common/cors';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: getAllowedOrigins() });
  await app.listen(3000);
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: /^http:\/\/localhost:\d+$/ });
  await app.listen(3000);
}
bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { json, urlencoded, type Request, type Response, type NextFunction } from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(json({ limit: '25mb' }));
  app.use(urlencoded({ extended: true, limit: '25mb' }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,        // strip unknown fields — DTOs are the contract, not free-form JSON
      forbidNonWhitelisted: true,
      transform: true,        // e.g. turn route/body strings into numbers where a DTO says @IsNumber
    }),
  );
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });
  const origins = process.env.CORS_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean);
  if (origins?.length) app.enableCors({ origin: origins });
  const port = process.env.PORT ?? 5000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
}
await bootstrap();

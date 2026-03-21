import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { RequestLoggingExceptionFilter } from './request-logging.exception-filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log', 'debug', 'verbose'],
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();
    const requestId = randomUUID();

    res.locals.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    res.on('finish', () => {
      if (res.statusCode < 400) {
        return;
      }

      logger.warn(
        JSON.stringify({
          event: 'request_completed_with_error',
          requestId,
          method: req.method,
          path: req.originalUrl ?? req.url,
          status: res.statusCode,
          durationMs: Date.now() - startTime,
        }),
      );
    });

    res.on('close', () => {
      if (res.writableEnded) {
        return;
      }

      logger.warn(
        JSON.stringify({
          event: 'request_aborted',
          requestId,
          method: req.method,
          path: req.originalUrl ?? req.url,
          durationMs: Date.now() - startTime,
        }),
      );
    });

    next();
  });

  app.enableCors();
  app.useGlobalFilters(new RequestLoggingExceptionFilter());
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();

import 'reflect-metadata';
import { BadRequestException, INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import type { AppOptions } from './config';
import { GenericErrorFilter } from './filters';

export function buildDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('API do dashboard de operações do armazém')
    .setDescription('Indicadores calculados no servidor, sobre a camada limpa (ADR 0007).')
    .setVersion('0.1.0')
    .build();
  return SwaggerModule.createDocument(app, config);
}

/** Cria a aplicação, sem a pôr a ouvir. Usada por main.ts, pelo gerador do OpenAPI e pelos testes. */
export async function createApp(options: AppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.register(options), {
    logger: options.quiet ? false : ['error', 'warn', 'log'],
  });
  if (options.quiet) Logger.overrideLogger(false);

  // CORS restrito (ADR 0010): origem não permitida é bloqueada com 403 e sem cabeçalhos CORS.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && origin !== options.frontendOrigin) {
      res.status(403).json({ statusCode: 403, message: 'Origem não permitida' });
      return;
    }
    next();
  });
  app.enableCors({ origin: options.frontendOrigin, methods: ['GET'] });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: () => new BadRequestException(),
    }),
  );
  app.useGlobalFilters(new GenericErrorFilter(options.quiet));

  SwaggerModule.setup('docs', app, buildDocument(app), { jsonDocumentUrl: 'openapi.json' });
  app.enableShutdownHooks();
  return app;
}

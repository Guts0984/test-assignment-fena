import { ERROR_MESSAGES } from '@fena/contracts';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { createInternalTokenVerifier, TOKEN_EXEMPT_PATHS } from './common/guards/internal-token.js';
import type { Env } from './config/env.schema.js';

/** Shared by main.ts and integration tests so tests exercise the real app config. */
export const configureApp = (app: NestExpressApplication): NestExpressApplication => {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const verify = createInternalTokenVerifier(config.get('INTERNAL_API_TOKEN', { infer: true }));

  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.disable('x-powered-by');
  // Outer fence before routing: without the BFF's token every path looks the same (401),
  // so the API surface can't be enumerated. The global guard re-checks routed requests.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (TOKEN_EXEMPT_PATHS.has(req.path) || verify(req.headers['x-internal-token'])) {
      next();
      return;
    }
    res
      .status(401)
      .json({ error: { code: 'UNAUTHENTICATED', message: ERROR_MESSAGES.UNAUTHENTICATED } });
  });
  // Internal API behind our own nginx; small JSON bodies only. No CORS: never browser-facing.
  app.useBodyParser('json', { limit: '64kb' });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  return app;
};

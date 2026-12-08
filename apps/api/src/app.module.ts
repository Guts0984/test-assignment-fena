import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { CommonModule } from './common/common.module.js';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter.js';
import { InternalTokenGuard } from './common/guards/internal-token.guard.js';
import { createValidationPipe } from './common/pipes/validation.pipe.js';
import { type Env, validateEnv } from './config/env.schema.js';
import { DatabaseModule } from './infra/database/database.module.js';
import { EventsModule } from './infra/events/events.module.js';
import { HealthModule } from './infra/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { CouponsModule } from './modules/coupons/coupons.module.js';
import { LiveModule } from './modules/live/live.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { RefundsModule } from './modules/refunds/refunds.module.js';
import { IdempotencyModule } from './infra/idempotency/idempotency.module.js';
import { SessionGuard } from './modules/auth/session.guard.js';
import { OutboxModule } from './infra/outbox/outbox.module.js';
import { QueueModule } from './infra/queue/queue.module.js';
import { RedisModule } from './infra/redis/redis.module.js';

const REQUEST_ID = /^[\w.-]{1,128}$/;

/** Request id from nginx (X-Request-Id) if well-formed, else a new one; echoed back. */
const requestId = (req: IncomingMessage, res: ServerResponse): string => {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
};

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          genReqId: requestId,
          customProps: () => ({ service: 'orders-api' }),
          // Never log secrets, session tokens or cookies.
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers["x-internal-token"]',
              'req.headers.cookie',
              '*.password',
            ],
            censor: '[redacted]',
          },
          autoLogging: { ignore: (req: IncomingMessage) => req.url === '/v1/health' },
        },
      }),
    }),
    CommonModule,
    DatabaseModule,
    RedisModule,
    QueueModule,
    OutboxModule,
    IdempotencyModule,
    EventsModule,
    HealthModule,
    AuthModule,
    CatalogModule,
    CouponsModule,
    // Before OrdersModule: `GET /orders/events` must win over `GET /orders/:id`.
    LiveModule,
    OrdersModule,
    PaymentsModule,
    RefundsModule,
  ],
  providers: [
    // Order matters: BFF trust first, then the customer session.
    { provide: APP_GUARD, useClass: InternalTokenGuard },
    { provide: APP_GUARD, useExisting: SessionGuard },
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}

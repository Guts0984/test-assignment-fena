import { QUEUES } from '@fena/platform';
import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import { ClockService } from './clock.service.js';
import { DatabaseService } from './database.service.js';
import { EventsPublisher } from './events.publisher.js';
import { RedisService } from './redis.service.js';

/** Database, Redis, clock, live events and every queue the worker produces to or consumes. */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- bullmq types the connection as any
        connection: { url: config.get('REDIS_URL', { infer: true }) },
        prefix: config.get('QUEUE_PREFIX', { infer: true }),
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUES.outbox },
      { name: QUEUES.orderExpiry },
      { name: QUEUES.maintenance },
      { name: QUEUES.email },
      { name: QUEUES.emailDlq },
      { name: QUEUES.refund },
    ),
  ],
  providers: [DatabaseService, RedisService, ClockService, EventsPublisher],
  exports: [BullModule, DatabaseService, RedisService, ClockService, EventsPublisher],
})
export class InfraModule {}

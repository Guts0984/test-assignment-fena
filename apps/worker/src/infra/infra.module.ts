import { QUEUES } from '@fena/messaging';
import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import { ClockService } from './clock.service.js';
import { DatabaseService } from './database.service.js';
import { EventsPublisher } from './events.publisher.js';
import { RedisService } from './redis.service.js';

const KEEP_DONE_A_DAY = { age: 86_400, count: 1000 };
/** Failed jobs stay in BullMQ's failed list for a week: `pnpm emails:retry` resends emails from there. */
const KEEP_FAILED_A_WEEK = { age: 604_800 };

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
    // Retry policy per queue; producers only pass a job id.
    BullModule.registerQueue(
      { name: QUEUES.outbox },
      { name: QUEUES.maintenance },
      {
        name: QUEUES.orderExpiry,
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: true,
          removeOnFail: 1000,
        },
      },
      {
        // [R-MAIL-2] 8 attempts, 2 s doubling, up to 20 % jitter.
        name: QUEUES.email,
        defaultJobOptions: {
          attempts: 8,
          backoff: { type: 'exponential', delay: 2000, jitter: 0.2 },
          removeOnComplete: KEEP_DONE_A_DAY,
          removeOnFail: KEEP_FAILED_A_WEEK,
        },
      },
      {
        name: QUEUES.refund,
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: KEEP_DONE_A_DAY,
          removeOnFail: KEEP_FAILED_A_WEEK,
        },
      },
    ),
  ],
  providers: [DatabaseService, RedisService, ClockService, EventsPublisher],
  exports: [BullModule, DatabaseService, RedisService, ClockService, EventsPublisher],
})
export class InfraModule {}

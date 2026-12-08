import { QUEUES } from '@fena/messaging';
import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';

/**
 * Producer side only. The API never processes jobs; the worker does. The API
 * touches queues just to drop a paid order's delayed expiry job (best-effort).
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        // bullmq's ConnectionOptions type resolves to `any` (ioredis typing) — value is a plain URL string.
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        connection: { url: config.get('REDIS_URL', { infer: true }) },
        prefix: config.get('QUEUE_PREFIX', { infer: true }),
      }),
    }),
    BullModule.registerQueue({ name: QUEUES.orderExpiry }),
  ],
  exports: [BullModule],
})
export class QueueModule {}

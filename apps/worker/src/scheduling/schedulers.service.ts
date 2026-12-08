import { QUEUES } from '@fena/platform';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { Env } from '../config/env.schema.js';
import { EXPIRY_JOBS } from '../expiry/expiry.processor.js';

const KEEP = { removeOnComplete: true, removeOnFail: 100 } as const;

/**
 * Repeatable jobs via BullMQ Job Schedulers (upsert = idempotent across restarts
 * and across several worker replicas).
 */
@Injectable()
export class SchedulersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchedulersService.name);

  constructor(
    @InjectQueue(QUEUES.outbox) private readonly outbox: Queue,
    @InjectQueue(QUEUES.orderExpiry) private readonly expiry: Queue,
    @InjectQueue(QUEUES.maintenance) private readonly maintenance: Queue,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.outbox.upsertJobScheduler(
      'outbox-relay',
      { every: this.config.get('OUTBOX_RELAY_EVERY_MS', { infer: true }) },
      { name: 'relay', opts: KEEP },
    );
    await this.expiry.upsertJobScheduler(
      'expiry-sweeper',
      { every: this.config.get('EXPIRY_SWEEP_EVERY_MS', { infer: true }) },
      { name: EXPIRY_JOBS.sweep, opts: KEEP },
    );
    await this.maintenance.upsertJobScheduler(
      'idempotency-gc',
      { every: 3_600_000 },
      { name: 'idempotency-gc', opts: KEEP },
    );
    this.logger.log('job schedulers registered');
  }
}

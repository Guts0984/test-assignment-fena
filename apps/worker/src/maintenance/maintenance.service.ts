import { idempotencyKeys } from '@fena/db';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lt } from 'drizzle-orm';
import type { Env } from '../config/env.schema.js';
import { ClockService } from '../infra/clock.service.js';
import { DatabaseService } from '../infra/database.service.js';

@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);
  private readonly ttlMs: number;

  constructor(
    private readonly database: DatabaseService,
    private readonly clock: ClockService,
    config: ConfigService<Env, true>,
  ) {
    this.ttlMs = config.get('IDEMPOTENCY_TTL_HOURS', { infer: true }) * 3_600_000;
  }

  /** Idempotency keys live 24 h [R-ORD-3]. */
  async purgeIdempotencyKeys(): Promise<number> {
    const cutoff = new Date(this.clock.now().getTime() - this.ttlMs);
    const deleted = await this.database.db
      .delete(idempotencyKeys)
      .where(lt(idempotencyKeys.createdAt, cutoff))
      .returning({ key: idempotencyKeys.key });
    if (deleted.length > 0) this.logger.log({ count: deleted.length }, 'idempotency keys purged');
    return deleted.length;
  }
}

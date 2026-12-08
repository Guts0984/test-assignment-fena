import { createDb, type Db, type DbHandle, type Tx } from '@fena/db';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { Env } from '../../config/env.schema.js';

/** Owns the pg pool for this API instance; repositories receive `db` or a `tx`. */
@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly handle: DbHandle;

  constructor(config: ConfigService<Env, true>) {
    this.handle = createDb(config.get('DATABASE_URL', { infer: true }), {
      max: config.get('DATABASE_POOL_MAX', { infer: true }),
      applicationName: 'orders-api',
    });
  }

  get db(): Db {
    return this.handle.db;
  }

  /** Runs `fn` in a transaction; any throw rolls back. */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.handle.db.transaction(fn);
  }

  async ping(): Promise<void> {
    await this.handle.db.execute(sql`select 1`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.handle.close();
  }
}

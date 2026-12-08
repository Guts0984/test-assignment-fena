import { createDb, type Db, type DbHandle, type Tx } from '@fena/db';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly handle: DbHandle;

  constructor(config: ConfigService<Env, true>) {
    this.handle = createDb(config.get('DATABASE_URL', { infer: true }), {
      max: config.get('DATABASE_POOL_MAX', { infer: true }),
      applicationName: 'orders-worker',
    });
  }

  get db(): Db {
    return this.handle.db;
  }

  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.handle.db.transaction(fn);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.handle.close();
  }
}

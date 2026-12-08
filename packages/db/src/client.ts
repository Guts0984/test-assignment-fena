import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgTransaction } from 'drizzle-orm/pg-core';
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { ExtractTablesWithRelations } from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema/index.js';

export type Schema = typeof schema;
export type Db = NodePgDatabase<Schema>;
export type Tx = PgTransaction<NodePgQueryResultHKT, Schema, ExtractTablesWithRelations<Schema>>;
/** Anything that can run a query: the pool-backed db or an open transaction. */
export type Executor = Db | Tx;

export type DbOptions = {
  readonly max?: number;
  readonly statementTimeoutMs?: number;
  readonly applicationName?: string;
};

export type DbHandle = {
  readonly db: Db;
  readonly pool: pg.Pool;
  readonly close: () => Promise<void>;
};

/** Pool + Drizzle client. Timeouts bound runaway queries and stuck transactions (docs/db.md §1). */
export const createDb = (url: string, options: DbOptions = {}): DbHandle => {
  const pool = new pg.Pool({
    connectionString: url,
    max: options.max ?? 10,
    statement_timeout: options.statementTimeoutMs ?? 5_000,
    idle_in_transaction_session_timeout: 10_000,
    application_name: options.applicationName ?? 'fena',
  });
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
};

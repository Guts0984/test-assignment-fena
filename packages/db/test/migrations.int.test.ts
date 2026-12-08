import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/client.js';
import { createTestDb, type TestDb } from '../src/testing/test-db.js';

describe('migrations', () => {
  let empty: TestDb;

  beforeAll(async () => {
    empty = await createTestDb({ migrated: false });
  });
  afterAll(async () => {
    await empty.drop();
  });

  it('apply cleanly to an empty database and create every table', async () => {
    await runMigrations(empty.db);

    const result = await empty.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
    );
    expect(result.rows.map((r) => r.table_name)).toEqual([
      'customers',
      'discount_coupons',
      'email_notifications',
      'idempotency_keys',
      'order_events',
      'order_items',
      'orders',
      'outbox',
      'payment_attempts',
      'products',
      'refunds',
    ]);
  });

  it('are idempotent when run again', async () => {
    await expect(runMigrations(empty.db)).resolves.toBeUndefined();
  });
});

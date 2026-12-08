import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, nullableTimestamp, uuidV7Pk } from './columns.js';
import { outboxStatus } from './enums.js';

/** Transactional outbox: side effects written in the same tx as the state change. */
export const outbox = pgTable(
  'outbox',
  {
    id: uuidV7Pk(),
    type: text('type').notNull(),
    aggregateId: uuid('aggregate_id').notNull(),
    payload: jsonb('payload').$type<Readonly<Record<string, unknown>>>().notNull(),
    status: outboxStatus('status').notNull().default('pending'),
    createdAt: createdAt(),
    dispatchedAt: nullableTimestamp('dispatched_at'),
  },
  (t) => [
    index('outbox_pending_idx')
      .on(t.createdAt)
      .where(sql`${t.status} = 'pending'`),
  ],
);

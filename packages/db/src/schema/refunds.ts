import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { nullableTimestamp, uuidV7Pk } from './columns.js';
import { refundStatus } from './enums.js';
import { orders } from './orders.js';

/** One full refund per order [R-REF-1]. */
export const refunds = pgTable(
  'refunds',
  {
    id: uuidV7Pk(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    status: refundStatus('status').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: nullableTimestamp('completed_at'),
  },
  (t) => [
    check('refunds_amount_check', sql`${t.amountMinor} >= 0`),
    check('refunds_attempts_check', sql`${t.attempts} >= 0`),
  ],
);

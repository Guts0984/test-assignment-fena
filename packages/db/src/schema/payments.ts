import { pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, uuidV7Pk } from './columns.js';
import { failureReason, paymentOutcome } from './enums.js';
import { orders } from './orders.js';

/** Every simulated payment attempt, shown on the timeline [R-PAY-3]. */
export const paymentAttempts = pgTable(
  'payment_attempts',
  {
    id: uuidV7Pk(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    outcome: paymentOutcome('outcome').notNull(),
    failureReason: failureReason('failure_reason'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('payment_attempts_order_key_unique').on(t.orderId, t.idempotencyKey)],
);

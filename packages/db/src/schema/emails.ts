import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { citext, createdAt, nullableTimestamp, updatedAt, uuidV7Pk } from './columns.js';
import { emailStatus, emailType } from './enums.js';
import { orders } from './orders.js';

/** One row per (order, email type); id doubles as SMTP Message-ID for dedupe [R-MAIL-3]. */
export const emailNotifications = pgTable(
  'email_notifications',
  {
    id: uuidV7Pk(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    type: emailType('type').notNull(),
    toEmail: citext('to_email').notNull(),
    status: emailStatus('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    sentAt: nullableTimestamp('sent_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('email_notifications_order_type_unique').on(t.orderId, t.type),
    check('email_notifications_attempts_check', sql`${t.attempts} >= 0`),
  ],
);

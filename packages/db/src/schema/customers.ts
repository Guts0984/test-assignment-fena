import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { citext, createdAt, updatedAt } from './columns.js';
import { currency, deliveryCountry } from './enums.js';

/** Existing customer data (`cus_*` ids), extended with a demo password hash. */
export const customers = pgTable(
  'customers',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: citext('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    deliveryCountry: deliveryCountry('delivery_country').notNull(),
    orderCurrency: currency('order_currency').notNull(),
    completedOrdersCount: integer('completed_orders_count').notNull().default(0),
    abandonedOrdersCount: integer('abandoned_orders_count').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('customers_completed_orders_count_check', sql`${t.completedOrdersCount} >= 0`),
    check('customers_abandoned_orders_count_check', sql`${t.abandonedOrdersCount} >= 0`),
  ],
);

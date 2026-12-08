import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  integer,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { nullableTimestamp, uuidV7Pk } from './columns.js';
import { customers } from './customers.js';
import { productCategory } from './enums.js';
import { orders } from './orders.js';

/** Normalised from `customer.discountCoupons[]`; single-use extension via used_at [R-CPN-5]. */
export const discountCoupons = pgTable(
  'discount_coupons',
  {
    id: uuidV7Pk(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    expired: boolean('expired').notNull().default(false),
    discountPercentage: integer('discount_percentage').notNull(),
    category: productCategory('category'),
    usedAt: nullableTimestamp('used_at'),
    usedOrderId: uuid('used_order_id').references((): AnyPgColumn => orders.id),
  },
  (t) => [
    unique('discount_coupons_customer_code_unique').on(t.customerId, t.code),
    check('discount_coupons_percentage_check', sql`${t.discountPercentage} BETWEEN 1 AND 100`),
    check('discount_coupons_code_upper_check', sql`${t.code} = upper(${t.code})`),
    check(
      'discount_coupons_used_consistency_check',
      sql`(${t.usedAt} IS NULL) = (${t.usedOrderId} IS NULL)`,
    ),
  ],
);

import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { citext, createdAt, nullableTimestamp, updatedAt, uuidV7Pk } from './columns.js';
import { discountCoupons } from './coupons.js';
import { customers } from './customers.js';
import { currency, deliveryCountry, orderStatus, paymentStatus, productCategory } from './enums.js';
import { products } from './products.js';

export const orders = pgTable(
  'orders',
  {
    id: uuidV7Pk(),
    // Human-readable FN-000123 [R-ORD-2].
    number: bigint('number', { mode: 'number' }).notNull().unique().generatedAlwaysAsIdentity(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    // Snapshots at creation [R-CUST-3].
    email: citext('email').notNull(),
    deliveryCountry: deliveryCountry('delivery_country').notNull(),
    currency: currency('currency').notNull(),
    vatRateBp: integer('vat_rate_bp').notNull(),
    couponId: uuid('coupon_id').references((): AnyPgColumn => discountCoupons.id),
    couponCode: text('coupon_code'),
    couponPercentage: integer('coupon_percentage'),
    couponCategory: productCategory('coupon_category'),
    subtotalMinor: integer('subtotal_minor').notNull(),
    discountMinor: integer('discount_minor').notNull(),
    vatMinor: integer('vat_minor').notNull(),
    totalMinor: integer('total_minor').notNull(),
    orderStatus: orderStatus('order_status').notNull(),
    paymentStatus: paymentStatus('payment_status').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    paidAt: nullableTimestamp('paid_at'),
    expiredAt: nullableTimestamp('expired_at'),
    refundedAt: nullableTimestamp('refunded_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      'orders_amounts_non_negative_check',
      sql`${t.subtotalMinor} >= 0 AND ${t.discountMinor} >= 0 AND ${t.vatMinor} >= 0 AND ${t.totalMinor} >= 0`,
    ),
    check(
      'orders_total_check',
      sql`${t.totalMinor} = ${t.subtotalMinor} - ${t.discountMinor} + ${t.vatMinor}`,
    ),
    check('orders_discount_le_subtotal_check', sql`${t.discountMinor} <= ${t.subtotalMinor}`),
    index('orders_customer_created_idx').on(t.customerId, t.createdAt.desc(), t.id),
    // Sweeper: unpaid orders by expiry [R-EXP-2].
    index('orders_unpaid_expires_idx')
      .on(t.expiresAt)
      .where(sql`${t.paymentStatus} IN ('awaiting_payment', 'failed')`),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuidV7Pk(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    // Price/name snapshots [R-PRICE-3].
    productName: text('product_name').notNull(),
    productCategory: productCategory('product_category'),
    unitPriceMinor: integer('unit_price_minor').notNull(),
    quantity: integer('quantity').notNull(),
    netMinor: integer('net_minor').notNull(),
    discountMinor: integer('discount_minor').notNull(),
    vatMinor: integer('vat_minor').notNull(),
    totalMinor: integer('total_minor').notNull(),
  },
  (t) => [
    unique('order_items_order_product_unique').on(t.orderId, t.productId),
    check('order_items_quantity_check', sql`${t.quantity} BETWEEN 1 AND 20`),
    check(
      'order_items_amounts_non_negative_check',
      sql`${t.unitPriceMinor} >= 0 AND ${t.netMinor} >= 0 AND ${t.discountMinor} >= 0 AND ${t.vatMinor} >= 0 AND ${t.totalMinor} >= 0`,
    ),
  ],
);

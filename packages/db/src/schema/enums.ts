import { pgEnum } from 'drizzle-orm/pg-core';

export const deliveryCountry = pgEnum('delivery_country', ['GB', 'IE']);
export const currency = pgEnum('currency', ['GBP', 'EUR']);
export const productCategory = pgEnum('product_category', ['furniture', 'electronics']);
export const orderStatus = pgEnum('order_status', [
  'pending',
  'confirmed',
  'cancelled',
  'refunded',
]);
export const paymentStatus = pgEnum('payment_status', [
  'awaiting_payment',
  'failed',
  'paid',
  'expired',
  'refund_pending',
  'refunded',
]);
export const paymentOutcome = pgEnum('payment_outcome', ['success', 'failure']);
export const failureReason = pgEnum('failure_reason', [
  'card_declined',
  'insufficient_funds',
  'authentication_failed',
]);
export const refundStatus = pgEnum('refund_status', ['requested', 'succeeded', 'failed']);
export const emailType = pgEnum('email_type', ['order_confirmed', 'refund_completed']);
export const emailStatus = pgEnum('email_status', [
  'queued',
  'sending',
  'retrying',
  'sent',
  'failed',
]);
export const outboxStatus = pgEnum('outbox_status', ['pending', 'dispatched']);

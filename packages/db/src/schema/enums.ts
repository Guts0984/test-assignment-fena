import { EMAIL_STATUSES, PAYMENT_FAILURE_REASONS } from '@fena/api-schema';
import {
  CURRENCIES,
  DELIVERY_COUNTRIES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PRODUCT_CATEGORIES,
} from '@fena/domain';
import { pgEnum } from 'drizzle-orm/pg-core';

export const deliveryCountry = pgEnum('delivery_country', DELIVERY_COUNTRIES);
export const currency = pgEnum('currency', CURRENCIES);
export const productCategory = pgEnum('product_category', PRODUCT_CATEGORIES);
export const orderStatus = pgEnum('order_status', ORDER_STATUSES);
export const paymentStatus = pgEnum('payment_status', PAYMENT_STATUSES);
export const failureReason = pgEnum('failure_reason', PAYMENT_FAILURE_REASONS);
export const emailStatus = pgEnum('email_status', EMAIL_STATUSES);

// Storage-only enums: no other package needs these values.
export const paymentOutcome = pgEnum('payment_outcome', ['success', 'failure']);
export const refundStatus = pgEnum('refund_status', ['requested', 'succeeded', 'failed']);
export const emailType = pgEnum('email_type', ['order_confirmed', 'refund_completed']);
export const outboxStatus = pgEnum('outbox_status', ['pending', 'dispatched']);

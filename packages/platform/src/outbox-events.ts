import { z } from 'zod';

/**
 * Outbox rows (written by the API in the state-change transaction) and the job
 * payloads the worker relays them into. Validated on both sides.
 */
export const orderCreatedPayloadSchema = z.object({
  orderId: z.uuid(),
  customerId: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type OrderCreatedPayload = z.infer<typeof orderCreatedPayloadSchema>;

export const OUTBOX_TYPES = [
  'order.created',
  'payment.succeeded',
  'refund.requested',
  'refund.completed',
] as const;
export type OutboxType = (typeof OUTBOX_TYPES)[number];

/** `order-expiry` queue job: expire this order if it is still unpaid and due. */
export const expiryJobSchema = z.object({ orderId: z.uuid() });
export type ExpiryJob = z.infer<typeof expiryJobSchema>;

export const paymentSucceededPayloadSchema = z.object({
  orderId: z.uuid(),
  customerId: z.string().min(1),
  emailNotificationId: z.uuid(),
});
export type PaymentSucceededPayload = z.infer<typeof paymentSucceededPayloadSchema>;

/** `email` queue job: deliver this notification (idempotent by notification id). */
export const emailJobSchema = z.object({ notificationId: z.uuid() });
export type EmailJob = z.infer<typeof emailJobSchema>;

/** `email-dlq` entry: a notification that exhausted its attempts. */
export const deadEmailJobSchema = emailJobSchema.extend({ lastError: z.string() });
export type DeadEmailJob = z.infer<typeof deadEmailJobSchema>;

export const emailJobId = (notificationId: string): string => `email-${notificationId}`;

/**
 * Email retry delay [R-MAIL-2]: min(2^n · 2 s, 5 min) ± 20 % jitter. `random` is
 * injectable so tests are deterministic.
 */
export const emailBackoffMs = (
  attemptsMade: number,
  random: () => number = Math.random,
): number => {
  const base = Math.min(2 ** Math.max(attemptsMade - 1, 0) * 2000, 300_000);
  return Math.round(base * (0.8 + random() * 0.4));
};

export const refundRequestedPayloadSchema = z.object({
  orderId: z.uuid(),
  customerId: z.string().min(1),
  refundId: z.uuid(),
});
export type RefundRequestedPayload = z.infer<typeof refundRequestedPayloadSchema>;

export const refundCompletedPayloadSchema = z.object({
  orderId: z.uuid(),
  customerId: z.string().min(1),
  emailNotificationId: z.uuid(),
});
export type RefundCompletedPayload = z.infer<typeof refundCompletedPayloadSchema>;

/** `refund` queue job: run the (simulated) provider refund for this request. */
export const refundJobSchema = z.object({ refundId: z.uuid() });
export type RefundJob = z.infer<typeof refundJobSchema>;

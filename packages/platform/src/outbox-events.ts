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

// BullMQ queues shared by the API (producer) and the worker (consumer), and their job payloads.
import { z } from 'zod';

export const QUEUES = {
  outbox: 'outbox',
  orderExpiry: 'order-expiry',
  email: 'email',
  refund: 'refund',
  maintenance: 'maintenance',
} as const;

/** `order-expiry` job: expire this order if it is still unpaid and due. */
export const expiryJobSchema = z.object({ orderId: z.uuid() });
export type ExpiryJob = z.infer<typeof expiryJobSchema>;

/** `email` job: deliver this notification (idempotent by notification id). */
export const emailJobSchema = z.object({ notificationId: z.uuid() });
export type EmailJob = z.infer<typeof emailJobSchema>;

/** `refund` job: run the (simulated) provider refund for this request. */
export const refundJobSchema = z.object({ refundId: z.uuid() });
export type RefundJob = z.infer<typeof refundJobSchema>;

// Deterministic job ids make enqueueing idempotent (BullMQ dedupes by id; BullMQ 6 forbids `:`).
export const expiryJobId = (orderId: string): string => `expire-${orderId}`;
export const emailJobId = (notificationId: string): string => `email-${notificationId}`;

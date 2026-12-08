/** BullMQ queue names shared by the API (producer) and the worker (consumer). */
export const QUEUES = {
  outbox: 'outbox',
  orderExpiry: 'order-expiry',
  email: 'email',
  emailDlq: 'email-dlq',
  refund: 'refund',
  maintenance: 'maintenance',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/** Deterministic job ids make enqueueing idempotent (BullMQ dedupes by id; BullMQ 6 forbids `:` in custom ids). */
export const expiryJobId = (orderId: string): string => `expire-${orderId}`;

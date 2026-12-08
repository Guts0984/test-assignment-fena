// Transactional outbox: side effects are rows written in the SAME transaction as the
// state change; the worker relays them to BullMQ. Payloads are validated on write and read.
import { outbox, type Tx } from '@fena/db';
import { z } from 'zod';

export const OUTBOX_TYPES = [
  'order.created',
  'payment.succeeded',
  'refund.requested',
  'refund.completed',
] as const;
export type OutboxType = (typeof OUTBOX_TYPES)[number];

const orderRef = { orderId: z.uuid(), customerId: z.string().min(1) };

const OUTBOX_PAYLOADS = {
  'order.created': z.object({ ...orderRef, expiresAt: z.iso.datetime({ offset: true }) }),
  'payment.succeeded': z.object({ ...orderRef, emailNotificationId: z.uuid() }),
  'refund.requested': z.object({ ...orderRef, refundId: z.uuid() }),
  'refund.completed': z.object({ ...orderRef, emailNotificationId: z.uuid() }),
} satisfies Record<OutboxType, z.ZodType>;

export type OutboxMessage = {
  [T in OutboxType]: { readonly type: T; readonly payload: z.infer<(typeof OUTBOX_PAYLOADS)[T]> };
}[OutboxType];

/** Writes an outbox row for the order in `message`; call it inside the state-change transaction. */
export const writeOutbox = async (tx: Tx, message: OutboxMessage): Promise<void> => {
  await tx.insert(outbox).values({
    type: message.type,
    aggregateId: message.payload.orderId,
    payload: OUTBOX_PAYLOADS[message.type].parse(message.payload),
  });
};

const isOutboxType = (type: string): type is OutboxType =>
  (OUTBOX_TYPES as readonly string[]).includes(type);

/** A stored row as a typed message, or null if its type is unknown or its payload malformed. */
export const parseOutboxRow = (row: {
  readonly type: string;
  readonly payload: unknown;
}): OutboxMessage | null => {
  if (!isOutboxType(row.type)) return null;
  const parsed = OUTBOX_PAYLOADS[row.type].safeParse(row.payload);
  // Validated boundary: the payload was parsed with the schema for exactly this type.
  return parsed.success ? ({ type: row.type, payload: parsed.data } as OutboxMessage) : null;
};

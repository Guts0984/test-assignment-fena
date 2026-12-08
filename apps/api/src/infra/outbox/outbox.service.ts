import { outbox, type Tx } from '@fena/db';
import { Injectable } from '@nestjs/common';

export type OutboxEvent = {
  readonly type: 'order.created' | 'payment.succeeded' | 'refund.requested' | 'refund.completed';
  readonly aggregateId: string;
  readonly payload: Readonly<Record<string, unknown>>;
};

/**
 * Transactional outbox: side effects are rows written in the SAME transaction as
 * the state change; the worker relays them to BullMQ. Requires a `tx` on purpose.
 */
@Injectable()
export class OutboxService {
  async write(tx: Tx, event: OutboxEvent): Promise<void> {
    await tx.insert(outbox).values({
      type: event.type,
      aggregateId: event.aggregateId,
      payload: event.payload,
    });
  }
}

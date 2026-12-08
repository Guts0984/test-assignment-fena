import { type OrderState, transition } from '@fena/domain';
import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import { ClockService } from '../../common/services/clock.service.js';
import { DatabaseService } from '../../infra/database/database.service.js';
import { EventsPublisher } from '../../infra/events/events.publisher.js';
import { IdempotencyService } from '../../infra/idempotency/idempotency.service.js';
import { OutboxService } from '../../infra/outbox/outbox.service.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { OrdersRepository } from '../orders/orders.repository.js';
import { PaymentsRepository } from '../payments/payments.repository.js';
import { RefundsRepository } from './refunds.repository.js';

const replayBodySchema = z.object({ orderId: z.uuid() });

/**
 * Full refund request [R-REF-1]: paid → refund_pending in one transaction with the
 * refund row and an outbox entry; the worker talks to the (simulated) provider.
 */
@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly refunds: RefundsRepository,
    private readonly payments: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly events: EventsPublisher,
    private readonly clock: ClockService,
  ) {}

  async request(customer: CustomerRow, orderId: string, key: string): Promise<void> {
    const ref = { customerId: customer.id, scope: 'orders.refund', key } as const;
    const requestHash = this.idempotency.hash({ orderId });
    const existing = await this.idempotency.find(ref);
    if (existing !== null) {
      this.replay(existing, requestHash);
      return;
    }

    const now = this.clock.now();
    let state: OrderState;
    try {
      state = await this.database.transaction(async (tx) => {
        await this.idempotency.claim(tx, ref, requestHash);
        const order = await this.payments.lockOwned(tx, orderId, customer.id);
        if (order === null) throw new DomainException('ORDER_NOT_FOUND');
        const next = transition(order, 'refund_requested');
        if (!next.ok) throw DomainException.from(next.error);
        const changed = await this.refunds.applyTransition(tx, {
          orderId,
          from: order,
          to: next.value,
          now,
        });
        if (!changed) throw new DomainException('ORDER_NOT_REFUNDABLE');

        const refundId = await this.refunds.request(tx, orderId, order.totalMinor, now);
        await this.orders.addEvent(tx, {
          orderId,
          type: 'refund_requested',
          data: { refundId, amountMinor: order.totalMinor },
          at: now,
        });
        await this.outbox.write(tx, {
          type: 'refund.requested',
          aggregateId: orderId,
          payload: { orderId, customerId: customer.id, refundId },
        });
        await this.idempotency.complete(tx, ref, 202, { orderId });
        return next.value;
      });
    } catch (error) {
      if (this.idempotency.isKeyConflict(error)) {
        const winner = await this.idempotency.find(ref);
        if (winner !== null) {
          this.replay(winner, requestHash);
          return;
        }
      }
      throw error;
    }

    this.logger.log({ orderId, customerId: customer.id }, 'refund requested');
    await this.events.publish(customer.id, {
      orderId,
      ...state,
      eventType: 'refund_requested',
      at: now.toISOString(),
    });
  }

  private replay(
    record: { requestHash: string; responseBody: unknown },
    requestHash: string,
  ): void {
    if (record.requestHash !== requestHash) throw new DomainException('IDEMPOTENCY_KEY_REUSED');
    replayBodySchema.parse(record.responseBody);
  }
}

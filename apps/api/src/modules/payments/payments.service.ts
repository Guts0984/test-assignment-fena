import type { PayRequest } from '@fena/contracts';
import { checkPayable, type OrderState, transition } from '@fena/domain';
import { expiryJobId, QUEUES } from '@fena/platform';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { z } from 'zod';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import { ClockService } from '../../common/services/clock.service.js';
import { DatabaseService } from '../../infra/database/database.service.js';
import { EventsPublisher } from '../../infra/events/events.publisher.js';
import { IdempotencyService } from '../../infra/idempotency/idempotency.service.js';
import { OutboxService } from '../../infra/outbox/outbox.service.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { OrdersRepository } from '../orders/orders.repository.js';
import { PaymentsRepository } from './payments.repository.js';

const replayBodySchema = z.object({ orderId: z.uuid() });

/**
 * Simulated payments [R-PAY-*]. One transaction: lock the order, check it is payable
 * (domain), record the attempt, conditional status UPDATE, and on success consume the
 * coupon, bump the counter and queue the confirmation email via the outbox.
 * The response never waits for email delivery [R-PAY-5].
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly payments: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly events: EventsPublisher,
    private readonly clock: ClockService,
    @InjectQueue(QUEUES.orderExpiry) private readonly expiryQueue: Queue,
  ) {}

  async pay(
    customer: CustomerRow,
    orderId: string,
    request: PayRequest,
    key: string,
  ): Promise<void> {
    const ref = { customerId: customer.id, scope: 'orders.pay', key } as const;
    const requestHash = this.idempotency.hash({ orderId, ...request });
    const existing = await this.idempotency.find(ref);
    if (existing !== null) {
      this.replay(existing, requestHash);
      return;
    }

    const now = this.clock.now();
    let result: { customerId: string; state: OrderState };
    try {
      result = await this.database.transaction(async (tx) => {
        await this.idempotency.claim(tx, ref, requestHash);
        const order = await this.payments.lockOwned(tx, orderId, customer.id);
        if (order === null) throw new DomainException('ORDER_NOT_FOUND');

        const payable = checkPayable(order, now);
        if (!payable.ok) throw DomainException.from(payable.error);
        const success = request.outcome === 'success';
        const next = transition(order, success ? 'payment_succeeded' : 'payment_failed');
        if (!next.ok) throw DomainException.from(next.error);

        const attemptId = await this.payments.addAttempt(tx, {
          orderId,
          outcome: request.outcome,
          failureReason: request.outcome === 'failure' ? request.failureReason : null,
          idempotencyKey: key,
          at: now,
        });
        const changed = await this.payments.applyTransition(tx, {
          orderId,
          from: order,
          to: next.value,
          now,
          paid: success,
        });
        // The row is locked and checked above; this is the SQL-level backstop.
        if (!changed) throw new DomainException('ORDER_NOT_PAYABLE');

        if (success) {
          if (order.couponId !== null) {
            const consumed = await this.payments.consumeCoupon(tx, order.couponId, orderId, now);
            if (!consumed) {
              throw new DomainException('COUPON_ALREADY_USED', { couponCode: order.couponCode });
            }
          }
          await this.payments.incrementCompleted(tx, customer.id);
          const emailId = await this.payments.queueConfirmationEmail(tx, order, now);
          await this.outbox.write(tx, {
            type: 'payment.succeeded',
            aggregateId: orderId,
            payload: { orderId, customerId: customer.id, emailNotificationId: emailId },
          });
        }
        await this.orders.addEvent(tx, {
          orderId,
          type: success ? 'payment_succeeded' : 'payment_failed',
          data:
            request.outcome === 'failure'
              ? { attemptId, failureReason: request.failureReason }
              : { attemptId },
          at: now,
        });
        await this.idempotency.complete(tx, ref, 200, { orderId });
        return { customerId: customer.id, state: next.value };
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

    this.logger.log({ orderId, customerId: customer.id, outcome: request.outcome }, 'payment');
    if (request.outcome === 'success') {
      // Best-effort: the expiry handler is a no-op for paid orders anyway.
      await this.expiryQueue.remove(expiryJobId(orderId)).catch(() => 0);
    }
    await this.events.publish(result.customerId, {
      orderId,
      ...result.state,
      eventType: request.outcome === 'success' ? 'payment_succeeded' : 'payment_failed',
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

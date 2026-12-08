import { writeOutbox } from '@fena/messaging';
import { type OrderState, transition } from '@fena/domain';
import { Injectable, Logger } from '@nestjs/common';
import { ClockService } from '../infra/clock.service.js';
import { DatabaseService } from '../infra/database.service.js';
import { EventsPublisher } from '../infra/events.publisher.js';
import { EmailNotificationsRepository } from '../shared/email-notifications.repository.js';
import { type OrderRow, OrdersRepository } from '../shared/orders.repository.js';
import { PaymentProviderStub } from './payment-provider.stub.js';
import { RefundsRepository } from './refunds.repository.js';

export type RefundOutcome = 'refunded' | 'skipped';

/**
 * Completes a requested refund [R-REF-*]. Idempotent: only a `requested` refund of a
 * `refund_pending` order is processed. Success restocks and queues the refund email;
 * the last failed attempt returns the order to `paid` so the customer can retry.
 */
@Injectable()
export class RefundService {
  private readonly logger = new Logger(RefundService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly refunds: RefundsRepository,
    private readonly orders: OrdersRepository,
    private readonly notifications: EmailNotificationsRepository,
    private readonly provider: PaymentProviderStub,
    private readonly events: EventsPublisher,
    private readonly clock: ClockService,
  ) {}

  async process(
    refundId: string,
    opts: { readonly finalAttempt: boolean },
  ): Promise<RefundOutcome> {
    const found = await this.refunds.findWithOrder(refundId);
    if (found === null) return 'skipped';
    const { refund, order } = found;
    if (refund.status !== 'requested' || order.paymentStatus !== 'refund_pending') return 'skipped';

    await this.refunds.countAttempt(refundId);
    try {
      // Same key on every retry of this request: if a previous attempt reached the
      // provider but we crashed before committing, the provider must not refund twice.
      // A re-request after a final failure (A23) has a new requestedAt → a new key.
      await this.provider.refund({
        orderId: order.id,
        amountMinor: refund.amountMinor,
        idempotencyKey: `refund-${refundId}-${String(refund.requestedAt.getTime())}`,
      });
    } catch (error) {
      await this.recordFailure(refundId, order, error, opts.finalAttempt);
      throw error;
    }

    const now = this.clock.now();
    const next = transition(order, 'refund_completed');
    if (!next.ok) return 'skipped';
    const done = await this.database.transaction(async (tx) => {
      const changed = await this.orders.applyTransition(tx, {
        id: order.id,
        from: order,
        to: next.value,
        now,
        stamps: { refundedAt: now },
      });
      if (!changed) return false;
      await this.refunds.markSucceeded(tx, refundId, now);
      // Restock [R-REF-2]; coupon and customer counters are deliberately untouched.
      await this.orders.releaseStock(tx, order.id);
      await this.orders.addEvent(tx, { orderId: order.id, type: 'refund_completed', at: now });
      const emailId = await this.notifications.create(tx, order, 'refund_completed', now);
      await writeOutbox(tx, {
        type: 'refund.completed',
        payload: { orderId: order.id, customerId: order.customerId, emailNotificationId: emailId },
      });
      return true;
    });
    if (!done) return 'skipped';
    this.logger.log({ orderId: order.id, customerId: order.customerId }, 'refund completed');
    await this.publish(order, next.value, 'refund_completed', now);
    return 'refunded';
  }

  private async recordFailure(
    refundId: string,
    order: OrderRow,
    error: unknown,
    finalAttempt: boolean,
  ): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    if (!finalAttempt) {
      await this.refunds.recordError(this.database.db, refundId, message, false);
      this.logger.warn({ orderId: order.id, err: message }, 'refund attempt failed');
      return;
    }
    const now = this.clock.now();
    const next = transition(order, 'refund_failed');
    if (!next.ok) return;
    await this.database.transaction(async (tx) => {
      await this.refunds.recordError(tx, refundId, message, true);
      const changed = await this.orders.applyTransition(tx, {
        id: order.id,
        from: order,
        to: next.value,
        now,
      });
      if (changed) {
        await this.orders.addEvent(tx, { orderId: order.id, type: 'refund_failed', at: now });
      }
    });
    this.logger.error({ orderId: order.id, err: message }, 'refund failed after retries');
    await this.publish(order, next.value, 'refund_failed', now);
  }

  private publish(order: OrderRow, state: OrderState, eventType: string, at: Date): Promise<void> {
    return this.events.publish(order.customerId, {
      orderId: order.id,
      ...state,
      eventType,
      at: at.toISOString(),
    });
  }
}

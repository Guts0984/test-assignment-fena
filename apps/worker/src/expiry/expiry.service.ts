import { isExpired, transition } from '@fena/domain';
import { Injectable, Logger } from '@nestjs/common';
import { ClockService } from '../infra/clock.service.js';
import { DatabaseService } from '../infra/database.service.js';
import { EventsPublisher } from '../infra/events.publisher.js';
import { OrdersRepository } from '../shared/orders.repository.js';

const SWEEP_BATCH = 100;

/**
 * Expires unpaid orders [R-EXP-1..3]. Idempotent: an order that is paid, already
 * expired or not yet due is left alone, so duplicate jobs and the sweeper are safe.
 */
@Injectable()
export class ExpiryService {
  private readonly logger = new Logger(ExpiryService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly orders: OrdersRepository,
    private readonly clock: ClockService,
    private readonly events: EventsPublisher,
  ) {}

  /** Returns true if this call expired the order. */
  async expire(orderId: string): Promise<boolean> {
    const now = this.clock.now();
    const expired = await this.database.transaction(async (tx) => {
      const order = await this.orders.findById(orderId, tx);
      if (order === null || !isExpired(order.expiresAt, now)) return null;
      const next = transition(order, 'expired');
      if (!next.ok) return null;
      const changed = await this.orders.applyTransition(tx, {
        id: order.id,
        from: order,
        to: next.value,
        now,
        stamps: { expiredAt: now },
      });
      if (!changed) return null;
      await this.orders.releaseStock(tx, order.id);
      await this.orders.incrementAbandoned(tx, order.customerId);
      await this.orders.addEvent(tx, { orderId: order.id, type: 'expired', at: now });
      return { customerId: order.customerId, state: next.value };
    });
    if (expired === null) return false;

    this.logger.log({ orderId, customerId: expired.customerId }, 'order expired');
    await this.events.publish(expired.customerId, {
      orderId,
      ...expired.state,
      eventType: 'expired',
      at: now.toISOString(),
    });
    return true;
  }

  /** Safety net for lost delayed jobs (Redis flush, restarts) [R-EXP-2]. */
  async sweep(): Promise<number> {
    const due = await this.orders.findDueUnpaid(this.clock.now(), SWEEP_BATCH);
    let count = 0;
    for (const id of due) {
      if (await this.expire(id)) count += 1;
    }
    if (count > 0) this.logger.log({ count }, 'sweeper expired orders');
    return count;
  }
}

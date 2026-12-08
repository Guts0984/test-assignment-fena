import {
  type DeadEmailJob,
  type EmailOrder,
  QUEUES,
  renderOrderConfirmed,
  renderRefundCompleted,
} from '@fena/platform';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { Env } from '../config/env.schema.js';
import { ClockService } from '../infra/clock.service.js';
import { DatabaseService } from '../infra/database.service.js';
import { EventsPublisher } from '../infra/events.publisher.js';
import { OrdersRepository } from '../shared/orders.repository.js';
import {
  EmailNotificationsRepository,
  type OrderItemRow,
  type OrderRow,
} from './email-notifications.repository.js';
import { FailureSimulator } from './failure-simulator.service.js';
import { MailTransportService } from './mail-transport.service.js';

export type SendOutcome = 'sent' | 'skipped';

/**
 * Delivers one notification [R-MAIL-*]. At-least-once: the notification id is the
 * SMTP Message-ID and an already `sent` row is skipped. A failure never touches the
 * order/payment status; it is recorded, retried by BullMQ, and dead-lettered last.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly appOrigin: string;

  constructor(
    private readonly database: DatabaseService,
    private readonly notifications: EmailNotificationsRepository,
    private readonly orders: OrdersRepository,
    private readonly transport: MailTransportService,
    private readonly failures: FailureSimulator,
    private readonly events: EventsPublisher,
    private readonly clock: ClockService,
    @InjectQueue(QUEUES.emailDlq) private readonly dlq: Queue<DeadEmailJob>,
    config: ConfigService<Env, true>,
  ) {
    this.appOrigin = config.get('APP_ORIGIN', { infer: true });
  }

  async send(
    notificationId: string,
    opts: { readonly finalAttempt: boolean },
  ): Promise<SendOutcome> {
    const data = await this.notifications.findWithOrder(notificationId);
    if (data === null) return 'skipped';
    if (!(await this.notifications.markSending(notificationId, this.clock.now()))) return 'skipped';
    const { notification, order, items } = data;
    const snapshot = this.snapshot(order, items);
    const rendered =
      notification.type === 'order_confirmed'
        ? renderOrderConfirmed(snapshot)
        : renderRefundCompleted(snapshot);

    try {
      if (this.failures.shouldFail()) throw new Error('Simulated transient SMTP failure');
      await this.transport.send({
        messageId: `<${notificationId}@fena.local>`,
        to: notification.toEmail,
        ...rendered,
      });
    } catch (error) {
      await this.recordFailure(notificationId, order, error, opts.finalAttempt);
      throw error;
    }

    const now = this.clock.now();
    await this.database.transaction(async (tx) => {
      await this.notifications.markSent(tx, notificationId, now);
      await this.orders.addEvent(tx, { orderId: order.id, type: 'email_sent', at: now });
    });
    this.logger.log({ orderId: order.id, notificationId }, 'email sent');
    await this.publish(order, 'email_sent', now);
    return 'sent';
  }

  private async recordFailure(
    notificationId: string,
    order: OrderRow,
    error: unknown,
    finalAttempt: boolean,
  ): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    const now = this.clock.now();
    if (!finalAttempt) {
      await this.notifications.markError(
        this.database.db,
        notificationId,
        'retrying',
        message,
        now,
      );
      this.logger.warn({ orderId: order.id, notificationId, err: message }, 'email attempt failed');
      await this.publish(order, 'email_retrying', now);
      return;
    }
    await this.database.transaction(async (tx) => {
      await this.notifications.markError(tx, notificationId, 'failed', message, now);
      await this.orders.addEvent(tx, { orderId: order.id, type: 'email_failed', at: now });
    });
    await this.dlq.add(
      'dead',
      { notificationId, lastError: message },
      { jobId: `dead-${notificationId}` },
    );
    this.logger.error({ orderId: order.id, notificationId, err: message }, 'email dead-lettered');
    await this.publish(order, 'email_failed', now);
  }

  private snapshot(order: OrderRow, items: readonly OrderItemRow[]): EmailOrder {
    return {
      number: order.number,
      currency: order.currency,
      deliveryCountry: order.deliveryCountry,
      vatRateBp: order.vatRateBp,
      couponCode: order.couponCode,
      subtotalMinor: order.subtotalMinor,
      discountMinor: order.discountMinor,
      vatMinor: order.vatMinor,
      totalMinor: order.totalMinor,
      lines: items.map((i) => ({
        name: i.productName,
        quantity: i.quantity,
        unitPriceMinor: i.unitPriceMinor,
        totalMinor: i.totalMinor,
      })),
      orderUrl: `${this.appOrigin}/orders/${order.id}`,
    };
  }

  private publish(order: OrderRow, eventType: string, at: Date): Promise<void> {
    return this.events.publish(order.customerId, {
      orderId: order.id,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      eventType,
      at: at.toISOString(),
    });
  }
}

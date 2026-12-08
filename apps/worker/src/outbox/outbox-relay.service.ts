import {
  refundCompletedPayloadSchema,
  refundRequestedPayloadSchema,
  type RefundJob,
  type EmailJob,
  emailJobId,
  paymentSucceededPayloadSchema,
  type ExpiryJob,
  expiryJobId,
  orderCreatedPayloadSchema,
  type OutboxType,
  QUEUES,
} from '@fena/platform';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { EMAIL_ATTEMPTS } from '../email/email.processor.js';
import { EXPIRY_JOBS } from '../expiry/expiry.processor.js';
import { REFUND_ATTEMPTS } from '../refunds/refund.processor.js';
import { ClockService } from '../infra/clock.service.js';
import { DatabaseService } from '../infra/database.service.js';
import { type OutboxRow, OutboxRepository } from './outbox.repository.js';

const BATCH = 100;

/**
 * Outbox → BullMQ relay. Enqueues inside the claiming transaction with a
 * deterministic jobId, so a crash between enqueue and commit only causes a
 * deduplicated re-enqueue — never a lost or doubled side effect.
 */
@Injectable()
export class OutboxRelayService {
  private readonly logger = new Logger(OutboxRelayService.name);

  /** Outbox types this worker knows how to relay; later blocks add routes. */
  private readonly routes: Partial<Record<OutboxType, (row: OutboxRow) => Promise<void>>> = {
    'order.created': (row) => this.scheduleExpiry(row),
    'payment.succeeded': (row) => this.queueEmail(row),
    'refund.requested': (row) => this.queueRefund(row),
    'refund.completed': (row) => this.queueRefundEmail(row),
  };

  constructor(
    private readonly database: DatabaseService,
    private readonly outbox: OutboxRepository,
    private readonly clock: ClockService,
    @InjectQueue(QUEUES.orderExpiry) private readonly expiryQueue: Queue<ExpiryJob>,
    @InjectQueue(QUEUES.email) private readonly emailQueue: Queue<EmailJob>,
    @InjectQueue(QUEUES.refund) private readonly refundQueue: Queue<RefundJob>,
  ) {}

  /** Relays one batch; returns how many rows were dispatched. */
  async relayBatch(): Promise<number> {
    const types = Object.keys(this.routes) as OutboxType[];
    return this.database.transaction(async (tx) => {
      const rows = await this.outbox.claimPending(tx, types, BATCH);
      for (const row of rows) {
        const route = this.routes[row.type as OutboxType];
        if (route !== undefined) await route(row);
      }
      await this.outbox.markDispatched(
        tx,
        rows.map((r) => r.id),
        this.clock.now(),
      );
      return rows.length;
    });
  }

  private async scheduleExpiry(row: OutboxRow): Promise<void> {
    const parsed = orderCreatedPayloadSchema.safeParse(row.payload);
    if (!parsed.success) {
      // A malformed row must not block the queue forever; the sweeper still expires the order.
      this.logger.error({ outboxId: row.id }, 'invalid order.created payload, skipped');
      return;
    }
    const { orderId, expiresAt } = parsed.data;
    const delay = Math.max(0, Date.parse(expiresAt) - this.clock.now().getTime());
    await this.expiryQueue.add(
      EXPIRY_JOBS.expire,
      { orderId },
      {
        jobId: expiryJobId(orderId),
        delay,
        attempts: 5,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: 1000,
      },
    );
  }

  /** Shared by payment.succeeded and (Block 10) refund.completed. */
  async enqueueEmail(notificationId: string): Promise<void> {
    await this.emailQueue.add(
      'send',
      { notificationId },
      {
        jobId: emailJobId(notificationId),
        attempts: EMAIL_ATTEMPTS,
        backoff: { type: 'custom' },
        removeOnComplete: { age: 86_400, count: 1000 },
        removeOnFail: { age: 604_800 },
      },
    );
  }

  private async queueEmail(row: OutboxRow): Promise<void> {
    const parsed = paymentSucceededPayloadSchema.safeParse(row.payload);
    if (!parsed.success) {
      this.logger.error({ outboxId: row.id }, 'invalid payment.succeeded payload, skipped');
      return;
    }
    await this.enqueueEmail(parsed.data.emailNotificationId);
  }

  private async queueRefund(row: OutboxRow): Promise<void> {
    const parsed = refundRequestedPayloadSchema.safeParse(row.payload);
    if (!parsed.success) {
      this.logger.error({ outboxId: row.id }, 'invalid refund.requested payload, skipped');
      return;
    }
    // One job per request (outbox row): a retry after a failed refund reuses the refund row.
    await this.refundQueue.add(
      'refund',
      { refundId: parsed.data.refundId },
      {
        jobId: `refund-${row.id}`,
        attempts: REFUND_ATTEMPTS,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { age: 86_400, count: 1000 },
        removeOnFail: { age: 604_800 },
      },
    );
  }

  private async queueRefundEmail(row: OutboxRow): Promise<void> {
    const parsed = refundCompletedPayloadSchema.safeParse(row.payload);
    if (!parsed.success) {
      this.logger.error({ outboxId: row.id }, 'invalid refund.completed payload, skipped');
      return;
    }
    await this.enqueueEmail(parsed.data.emailNotificationId);
  }
}

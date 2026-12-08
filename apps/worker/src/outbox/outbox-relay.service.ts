import {
  type EmailJob,
  emailJobId,
  type ExpiryJob,
  expiryJobId,
  type OutboxMessage,
  parseOutboxRow,
  QUEUES,
  type RefundJob,
} from '@fena/messaging';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { EXPIRY_JOBS } from '../expiry/expiry.processor.js';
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
    return this.database.transaction(async (tx) => {
      const rows = await this.outbox.claimPending(tx, BATCH);
      for (const row of rows) {
        const message = parseOutboxRow(row);
        if (message === null) {
          // A malformed row must not block the queue forever; e.g. the sweeper still expires the order.
          this.logger.error({ outboxId: row.id, type: row.type }, 'invalid outbox row, skipped');
          continue;
        }
        await this.relay(message, row);
      }
      await this.outbox.markDispatched(
        tx,
        rows.map((r) => r.id),
        this.clock.now(),
      );
      return rows.length;
    });
  }

  private async relay(message: OutboxMessage, row: OutboxRow): Promise<void> {
    switch (message.type) {
      case 'order.created':
        return this.scheduleExpiry(message.payload.orderId, message.payload.expiresAt);
      case 'payment.succeeded':
      case 'refund.completed':
        return this.enqueueEmail(message.payload.emailNotificationId);
      case 'refund.requested':
        return this.queueRefund(message.payload.refundId, row);
    }
  }

  private async scheduleExpiry(orderId: string, expiresAt: string): Promise<void> {
    const delay = Math.max(0, Date.parse(expiresAt) - this.clock.now().getTime());
    await this.expiryQueue.add(
      EXPIRY_JOBS.expire,
      { orderId },
      { jobId: expiryJobId(orderId), delay },
    );
  }

  private async enqueueEmail(notificationId: string): Promise<void> {
    await this.emailQueue.add('send', { notificationId }, { jobId: emailJobId(notificationId) });
  }

  private async queueRefund(refundId: string, row: OutboxRow): Promise<void> {
    // One job per request (outbox row): a retry after a failed refund reuses the refund row.
    await this.refundQueue.add('refund', { refundId }, { jobId: `refund-${row.id}` });
  }
}

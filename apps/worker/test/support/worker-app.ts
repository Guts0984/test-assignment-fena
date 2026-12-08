// Boots the real WorkerModule against a cloned database and an isolated queue prefix,
// with processors, schedulers and the heartbeat replaced: tests drive the services directly
// (deterministic, no background job racing the assertions).
import { randomUUID } from 'node:crypto';
import { orderItems, orders, seed } from '@fena/db';
import { createTestDb, type TestDb } from '@fena/db/testing';
import { Test, type TestingModule } from '@nestjs/testing';
import { ClockService } from '../../src/infra/clock.service.js';
import { FakeClock } from './fake-clock.js';

/** In-memory SMTP: records what would have been sent. */
export class FakeMail {
  readonly sent: { messageId: string; to: string; subject: string; text: string }[] = [];

  send(mail: { messageId: string; to: string; subject: string; text: string }): Promise<void> {
    this.sent.push(mail);
    return Promise.resolve();
  }
}

export type WorkerTestApp = {
  readonly app: TestingModule;
  readonly db: TestDb;
  readonly clock: FakeClock;
  readonly mail: FakeMail;
  /** Number of upcoming send attempts that fail (deterministic stand-in for EMAIL_FAILURE_RATE). */
  readonly failures: { failNext: number };
  /** Number of upcoming provider refunds that fail. */
  readonly provider: { failNext: number };
  readonly insertOrder: (input: {
    readonly customerId?: string;
    readonly paymentStatus?: 'awaiting_payment' | 'failed' | 'paid' | 'refund_pending';
    readonly expiresAt: Date;
    readonly items: readonly { readonly productId: string; readonly quantity: number }[];
  }) => Promise<string>;
  readonly close: () => Promise<void>;
};

export const createWorkerTestApp = async (): Promise<WorkerTestApp> => {
  const db = await createTestDb();
  process.env.DATABASE_URL = db.url;
  process.env.QUEUE_PREFIX = `bull-test-${randomUUID()}`;
  process.env.LOG_LEVEL = 'silent';
  await seed(db.db, { passwordHash: 'unused', reset: false });

  const { WorkerModule } = await import('../../src/worker.module.js');
  const { ExpiryProcessor } = await import('../../src/expiry/expiry.processor.js');
  const { OutboxRelayProcessor } = await import('../../src/outbox/outbox-relay.processor.js');
  const { MaintenanceProcessor } = await import('../../src/maintenance/maintenance.processor.js');
  const { SchedulersService } = await import('../../src/scheduling/schedulers.service.js');
  const { HeartbeatService } = await import('../../src/heartbeat/heartbeat.service.js');
  const { EmailProcessor } = await import('../../src/email/email.processor.js');
  const { MailTransportService } = await import('../../src/email/mail-transport.service.js');
  const { FailureSimulator } = await import('../../src/email/failure-simulator.service.js');
  const { RefundProcessor } = await import('../../src/refunds/refund.processor.js');
  const { PaymentProviderStub } = await import('../../src/refunds/payment-provider.stub.js');

  const clock = new FakeClock();
  const mail = new FakeMail();
  const failures = {
    failNext: 0,
    shouldFail(): boolean {
      if (this.failNext > 0) {
        this.failNext -= 1;
        return true;
      }
      return false;
    },
  };
  const provider = {
    failNext: 0,
    refund(): Promise<void> {
      if (this.failNext > 0) {
        this.failNext -= 1;
        return Promise.reject(new Error('Simulated provider error'));
      }
      return Promise.resolve();
    },
  };
  const app = await Test.createTestingModule({ imports: [WorkerModule] })
    .overrideProvider(ClockService)
    .useValue(clock)
    .overrideProvider(ExpiryProcessor)
    .useValue({})
    .overrideProvider(OutboxRelayProcessor)
    .useValue({})
    .overrideProvider(MaintenanceProcessor)
    .useValue({})
    .overrideProvider(SchedulersService)
    .useValue({})
    .overrideProvider(HeartbeatService)
    .useValue({})
    .overrideProvider(EmailProcessor)
    .useValue({})
    .overrideProvider(MailTransportService)
    .useValue(mail)
    .overrideProvider(FailureSimulator)
    .useValue(failures)
    .overrideProvider(RefundProcessor)
    .useValue({})
    .overrideProvider(PaymentProviderStub)
    .useValue(provider)
    .compile();
  await app.init();

  return {
    app,
    db,
    clock,
    mail,
    failures,
    provider,
    insertOrder: async (input) => {
      const [row] = await db.db
        .insert(orders)
        .values({
          customerId: input.customerId ?? 'cus_alice',
          email: 'alice@example.com',
          deliveryCountry: 'GB',
          currency: 'GBP',
          vatRateBp: 2000,
          subtotalMinor: 0,
          discountMinor: 0,
          vatMinor: 0,
          totalMinor: 0,
          orderStatus:
            input.paymentStatus === 'paid' || input.paymentStatus === 'refund_pending'
              ? 'confirmed'
              : 'pending',
          paymentStatus: input.paymentStatus ?? 'awaiting_payment',
          expiresAt: input.expiresAt,
        })
        .returning({ id: orders.id });
      if (row === undefined) throw new Error('insert failed');
      await db.db.insert(orderItems).values(
        input.items.map((i) => ({
          orderId: row.id,
          productId: i.productId,
          productName: i.productId,
          productCategory: null,
          unitPriceMinor: 0,
          quantity: i.quantity,
          netMinor: 0,
          discountMinor: 0,
          vatMinor: 0,
          totalMinor: 0,
        })),
      );
      return row.id;
    },
    close: async () => {
      await app.close();
      await db.drop();
    },
  };
};

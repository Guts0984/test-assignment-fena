// Boots the real WorkerModule against a cloned database and an isolated queue prefix,
// with processors, schedulers and the heartbeat replaced: tests drive the services directly
// (deterministic, no background job racing the assertions).
import { randomUUID } from 'node:crypto';
import { orderItems, orders, seed } from '@fena/db';
import { createTestDb, type TestDb } from '@fena/db/testing';
import { Test, type TestingModule } from '@nestjs/testing';
import { ClockService } from '../../src/infra/clock.service.js';
import { FakeClock } from './fake-clock.js';

export type WorkerTestApp = {
  readonly app: TestingModule;
  readonly db: TestDb;
  readonly clock: FakeClock;
  readonly insertOrder: (input: {
    readonly customerId?: string;
    readonly paymentStatus?: 'awaiting_payment' | 'failed' | 'paid';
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

  const clock = new FakeClock();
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
    .compile();
  await app.init();

  return {
    app,
    db,
    clock,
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
          orderStatus: input.paymentStatus === 'paid' ? 'confirmed' : 'pending',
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

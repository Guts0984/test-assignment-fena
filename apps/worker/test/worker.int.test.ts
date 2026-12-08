import { customers, idempotencyKeys, orderEvents, orders, outbox, products } from '@fena/db';
import { customerChannel, expiryJobId, QUEUES } from '@fena/platform';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { eq } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ExpiryService } from '../src/expiry/expiry.service.js';
import { MaintenanceService } from '../src/maintenance/maintenance.service.js';
import { OutboxRelayService } from '../src/outbox/outbox-relay.service.js';
import { createWorkerTestApp, type WorkerTestApp } from './support/worker-app.js';

describe('worker: outbox relay, expiry, maintenance', () => {
  let t: WorkerTestApp;
  let expiry: ExpiryService;

  beforeAll(async () => {
    t = await createWorkerTestApp();
    expiry = t.app.get(ExpiryService);
  });
  afterAll(async () => {
    await t.close();
  });

  const stockOf = async (id: string) =>
    (await t.db.db.select().from(products).where(eq(products.id, id)))[0]?.inStock;
  const abandonedOf = async (id: string) =>
    (await t.db.db.select().from(customers).where(eq(customers.id, id)))[0]?.abandonedOrdersCount;
  const orderOf = async (id: string) =>
    (await t.db.db.select().from(orders).where(eq(orders.id, id)))[0];
  const past = () => new Date(t.clock.now().getTime() - 1000);
  const future = () => new Date(t.clock.now().getTime() + 60_000);

  describe('expiry [R-EXP-1..3, R-STOCK-3]', () => {
    it('expires a due order once: status, stock, counter, timeline, live event', async () => {
      const sub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
      const messages: string[] = [];
      await sub.subscribe(customerChannel('cus_james'));
      sub.on('message', (_channel, message: string) => messages.push(message));

      const stock = await stockOf('prd_mug');
      const abandoned = await abandonedOf('cus_james');
      const id = await t.insertOrder({
        customerId: 'cus_james',
        expiresAt: past(),
        items: [{ productId: 'prd_mug', quantity: 2 }],
      });

      expect(await expiry.expire(id)).toBe(true);
      // Duplicate job / sweeper racing the job: a no-op, nothing released twice.
      expect(await expiry.expire(id)).toBe(false);

      expect(await orderOf(id)).toMatchObject({
        orderStatus: 'cancelled',
        paymentStatus: 'expired',
        expiredAt: t.clock.now(),
      });
      expect(await stockOf('prd_mug')).toBe((stock ?? 0) + 2);
      expect(await abandonedOf('cus_james')).toBe((abandoned ?? 0) + 1);
      const events = await t.db.db.select().from(orderEvents).where(eq(orderEvents.orderId, id));
      expect(events.map((e) => e.type)).toEqual(['expired']);
      await expect.poll(() => messages.length).toBe(1);
      expect(JSON.parse(messages[0] ?? '{}')).toMatchObject({
        orderId: id,
        paymentStatus: 'expired',
        eventType: 'expired',
      });
      await sub.quit();
    });

    it.each([
      ['a paid order', 'paid' as const, past],
      ['an order not yet due', 'awaiting_payment' as const, future],
    ])('never expires %s', async (_label, paymentStatus, expiresAt) => {
      const id = await t.insertOrder({
        paymentStatus,
        expiresAt: expiresAt(),
        items: [{ productId: 'prd_mug', quantity: 1 }],
      });
      expect(await expiry.expire(id)).toBe(false);
      expect((await orderOf(id))?.paymentStatus).toBe(paymentStatus);
    });

    it('expires an order whose last payment attempt failed', async () => {
      const id = await t.insertOrder({
        paymentStatus: 'failed',
        expiresAt: past(),
        items: [{ productId: 'prd_mug', quantity: 1 }],
      });
      expect(await expiry.expire(id)).toBe(true);
    });

    it('sweeper expires orphaned due orders whose delayed job was lost', async () => {
      const due = await Promise.all(
        [1, 2, 3].map(() =>
          t.insertOrder({ expiresAt: past(), items: [{ productId: 'prd_notebook', quantity: 1 }] }),
        ),
      );
      const notDue = await t.insertOrder({
        expiresAt: future(),
        items: [{ productId: 'prd_notebook', quantity: 1 }],
      });
      expect(await expiry.sweep()).toBeGreaterThanOrEqual(3);
      for (const id of due) expect((await orderOf(id))?.paymentStatus).toBe('expired');
      expect((await orderOf(notDue))?.paymentStatus).toBe('awaiting_payment');
    });
  });

  describe('outbox relay', () => {
    it('two concurrent relays dispatch each row once and enqueue one delayed job per order', async () => {
      const queue = t.app.get<Queue>(getQueueToken(QUEUES.orderExpiry));
      const relay = t.app.get(OutboxRelayService);
      const ids = await Promise.all(
        Array.from({ length: 30 }, () =>
          t.insertOrder({ expiresAt: future(), items: [{ productId: 'prd_mug', quantity: 1 }] }),
        ),
      );
      await t.db.db.insert(outbox).values(
        ids.map((orderId) => ({
          type: 'order.created',
          aggregateId: orderId,
          payload: { orderId, customerId: 'cus_alice', expiresAt: future().toISOString() },
        })),
      );
      // An unrouted type (handled by a later block) stays pending.
      await t.db.db.insert(outbox).values({
        type: 'payment.succeeded',
        aggregateId: ids[0] ?? '',
        payload: {},
      });

      const [a, b] = await Promise.all([relay.relayBatch(), relay.relayBatch()]);
      expect(a + b).toBe(30);
      expect(await relay.relayBatch()).toBe(0);

      const rows = await t.db.db.select().from(outbox);
      expect(
        rows.filter((r) => r.type === 'order.created').every((r) => r.status === 'dispatched'),
      ).toBe(true);
      expect(rows.find((r) => r.type === 'payment.succeeded')?.status).toBe('pending');

      expect(await queue.getDelayedCount()).toBe(30);
      const job = await queue.getJob(expiryJobId(ids[0] ?? ''));
      expect(job?.opts.delay).toBe(60_000);
      await queue.obliterate({ force: true });
    });
  });

  describe('maintenance', () => {
    it('purges idempotency keys older than 24 h and keeps fresh ones', async () => {
      const old = new Date(t.clock.now().getTime() - 25 * 3_600_000);
      await t.db.db.insert(idempotencyKeys).values([
        {
          customerId: 'cus_alice',
          scope: 'orders.create',
          key: 'old',
          requestHash: 'h',
          responseStatus: 201,
          responseBody: {},
          createdAt: old,
        },
        {
          customerId: 'cus_alice',
          scope: 'orders.create',
          key: 'new',
          requestHash: 'h',
          responseStatus: 201,
          responseBody: {},
          createdAt: t.clock.now(),
        },
      ]);
      expect(await t.app.get(MaintenanceService).purgeIdempotencyKeys()).toBe(1);
      const left = await t.db.db.select().from(idempotencyKeys);
      expect(left.map((k) => k.key)).toEqual(['new']);
    });
  });
});

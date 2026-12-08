import {
  customers,
  emailNotifications,
  orderEvents,
  orders,
  outbox,
  products,
  refunds,
} from '@fena/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RefundService } from '../src/refunds/refund.service.js';
import { createWorkerTestApp, type WorkerTestApp } from './support/worker-app.js';

describe('refund processing [R-REF-*]', () => {
  let t: WorkerTestApp;
  let service: RefundService;

  beforeAll(async () => {
    t = await createWorkerTestApp();
    service = t.app.get(RefundService);
  });
  afterAll(async () => {
    await t.close();
  });

  const pendingRefund = async () => {
    const orderId = await t.insertOrder({
      paymentStatus: 'refund_pending',
      expiresAt: new Date(),
      items: [{ productId: 'prd_throw', quantity: 2 }],
    });
    const [row] = await t.db.db
      .insert(refunds)
      .values({ orderId, status: 'requested', amountMinor: 1000 })
      .returning({ id: refunds.id });
    if (row === undefined) throw new Error('insert failed');
    return { orderId, refundId: row.id };
  };
  const stock = async () =>
    (await t.db.db.select().from(products).where(eq(products.id, 'prd_throw')))[0]?.inStock ?? 0;
  const counters = async () =>
    (await t.db.db.select().from(customers).where(eq(customers.id, 'cus_alice')))[0];
  const orderOf = async (id: string) =>
    (await t.db.db.select().from(orders).where(eq(orders.id, id)))[0];

  it('refunds once: order refunded, restocked, refund email queued, counters untouched', async () => {
    const { orderId, refundId } = await pendingRefund();
    const before = { stock: await stock(), counters: await counters() };

    expect(await service.process(refundId, { finalAttempt: false })).toBe('refunded');
    expect(await service.process(refundId, { finalAttempt: false })).toBe('skipped');

    expect(await orderOf(orderId)).toMatchObject({
      orderStatus: 'refunded',
      paymentStatus: 'refunded',
      refundedAt: t.clock.now(),
    });
    expect(await stock()).toBe(before.stock + 2);
    expect(await counters()).toEqual(before.counters);
    const [email] = await t.db.db
      .select()
      .from(emailNotifications)
      .where(eq(emailNotifications.orderId, orderId));
    expect(email).toMatchObject({ type: 'refund_completed', status: 'queued' });
    const box = await t.db.db.select().from(outbox).where(eq(outbox.aggregateId, orderId));
    expect(box.map((r) => r.type)).toEqual(['refund.completed']);
  });

  it('after the final failed attempt the order is paid again and the failure is on the timeline', async () => {
    const { orderId, refundId } = await pendingRefund();
    const before = await stock();
    t.provider.failNext = 2;
    await expect(service.process(refundId, { finalAttempt: false })).rejects.toThrow();
    expect((await orderOf(orderId))?.paymentStatus).toBe('refund_pending');
    await expect(service.process(refundId, { finalAttempt: true })).rejects.toThrow();

    expect(await orderOf(orderId)).toMatchObject({
      orderStatus: 'confirmed',
      paymentStatus: 'paid',
    });
    const [refund] = await t.db.db.select().from(refunds).where(eq(refunds.id, refundId));
    expect(refund).toMatchObject({ status: 'failed', attempts: 2 });
    const events = await t.db.db.select().from(orderEvents).where(eq(orderEvents.orderId, orderId));
    expect(events.map((e) => e.type)).toEqual(['refund_failed']);
    expect(await stock()).toBe(before);
  });
});

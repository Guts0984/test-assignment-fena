import { randomUUID } from 'node:crypto';
import { orderDetailSchema } from '@fena/api-schema';
import { discountCoupons, orders, outbox, refunds } from '@fena/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signIn } from './support/session.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Session = Awaited<ReturnType<typeof signIn>>;

describe('refund requests [R-REF-1]', () => {
  let t: TestApp;
  let niamh: Session; // IE/EUR
  let alice: Session;

  beforeAll(async () => {
    t = await createTestApp();
    await t.seed();
    niamh = await signIn(t, 'niamh@example.ie');
    alice = await signIn(t, 'alice@example.com');
  });
  afterAll(async () => {
    await t.close();
  });

  const order = async (s: Session, email: string, paid: boolean, couponCode?: string) => {
    const created = await s.post(
      '/v1/orders',
      {
        email,
        items: [{ productId: 'prd_mug', quantity: 1 }],
        ...(couponCode ? { couponCode } : {}),
      },
      { 'Idempotency-Key': randomUUID() },
    );
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = String(created.body.id);
    if (paid) {
      const res = await s.post(
        `/v1/orders/${id}/payments`,
        { outcome: 'success' },
        { 'Idempotency-Key': randomUUID() },
      );
      expect(res.status).toBe(200);
    }
    return id;
  };
  const refund = (s: Session, id: string, key: string = randomUUID()) =>
    s.post(`/v1/orders/${id}/refund`, {}, { 'Idempotency-Key': key });

  it('accepts a paid order: 202 refund_pending, refund row and outbox entry; coupon stays used', async () => {
    const id = await order(alice, 'alice@example.com', true, 'WELCOME10');
    const res = await refund(alice, id);
    expect(res.status).toBe(202);
    expect(orderDetailSchema.parse(res.body)).toMatchObject({
      orderStatus: 'confirmed',
      paymentStatus: 'refund_pending',
      actions: { canPay: false, canRefund: false },
    });
    const [row] = await t.db.db.select().from(refunds).where(eq(refunds.orderId, id));
    expect(row).toMatchObject({ status: 'requested', amountMinor: res.body.totalMinor });
    const box = await t.db.db
      .select()
      .from(outbox)
      .where(and(eq(outbox.aggregateId, id), eq(outbox.type, 'refund.requested')));
    expect(box).toHaveLength(1);
    const [coupon] = await t.db.db
      .select()
      .from(discountCoupons)
      .where(
        and(eq(discountCoupons.customerId, 'cus_alice'), eq(discountCoupons.code, 'WELCOME10')),
      );
    expect(coupon?.usedOrderId).toBe(id); // R-CPN-6: never restored
  });

  it.each([
    ['an unpaid order', false],
    ['a second refund of the same order', true],
  ])('rejects %s with 409 ORDER_NOT_REFUNDABLE', async (_label, paid) => {
    const id = await order(niamh, 'niamh@example.ie', paid);
    if (paid) expect((await refund(niamh, id)).status).toBe(202);
    const res = await refund(niamh, id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ORDER_NOT_REFUNDABLE');
  });

  it('replays the same key and lets a failed refund be requested again', async () => {
    const id = await order(niamh, 'niamh@example.ie', true);
    const key = randomUUID();
    expect((await refund(niamh, id, key)).status).toBe(202);
    expect((await refund(niamh, id, key)).status).toBe(202);
    // Worker gave up: back to paid (refund_failed) → the customer may try again.
    await t.db.db.update(orders).set({ paymentStatus: 'paid' }).where(eq(orders.id, id));
    await t.db.db
      .update(refunds)
      .set({ status: 'failed', attempts: 5 })
      .where(eq(refunds.orderId, id));
    expect((await refund(niamh, id)).status).toBe(202);
    const rows = await t.db.db.select().from(refunds).where(eq(refunds.orderId, id));
    expect(rows).toEqual([expect.objectContaining({ status: 'requested', attempts: 0 })]);
  });

  it("404s another customer's order", async () => {
    const id = await order(alice, 'alice@example.com', true);
    expect((await refund(niamh, id)).status).toBe(404);
  });
});

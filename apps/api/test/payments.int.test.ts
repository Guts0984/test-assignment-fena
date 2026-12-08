import { randomUUID } from 'node:crypto';
import { orderDetailSchema } from '@fena/api-schema';
import { customers, discountCoupons, emailNotifications, outbox, paymentAttempts } from '@fena/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signIn } from './support/session.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Session = Awaited<ReturnType<typeof signIn>>;

describe('payments [R-PAY-*]', () => {
  let t: TestApp;
  let oliver: Session; // GB/GBP
  let alice: Session;

  beforeAll(async () => {
    t = await createTestApp();
    await t.seed();
    oliver = await signIn(t, 'oliver@example.com');
    alice = await signIn(t, 'alice@example.com');
  });
  afterAll(async () => {
    await t.close();
  });

  const newOrder = async (
    s: Session,
    email: string,
    couponCode?: string,
    productId = 'prd_charger',
  ) => {
    const res = await s.post(
      '/v1/orders',
      { email, items: [{ productId, quantity: 1 }], ...(couponCode ? { couponCode } : {}) },
      { 'Idempotency-Key': randomUUID() },
    );
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return orderDetailSchema.parse(res.body);
  };
  const pay = (s: Session, id: string, body: object, key: string = randomUUID()) =>
    s.post(`/v1/orders/${id}/payments`, body, { 'Idempotency-Key': key });
  const completedOf = async (id: string) =>
    (await t.db.db.select().from(customers).where(eq(customers.id, id)))[0]?.completedOrdersCount;

  it('success: paid + confirmed, coupon consumed, counter, email queued via outbox', async () => {
    const order = await newOrder(alice, 'alice@example.com', 'WELCOME10');
    const completed = await completedOf('cus_alice');

    const res = await pay(alice, order.id, { outcome: 'success' });
    expect(res.status).toBe(200);
    const paid = orderDetailSchema.parse(res.body);
    expect(paid).toMatchObject({
      orderStatus: 'confirmed',
      paymentStatus: 'paid',
      paidAt: t.clock.now().toISOString(),
      actions: { canPay: false, canRefund: true },
      emailNotification: { status: 'queued', attempts: 0 },
    });
    expect(paid.paymentAttempts.map((a) => a.outcome)).toEqual(['success']);
    expect(paid.timeline.map((e) => e.type)).toEqual(['created', 'payment_succeeded']);
    expect(await completedOf('cus_alice')).toBe((completed ?? 0) + 1);

    const [coupon] = await t.db.db
      .select()
      .from(discountCoupons)
      .where(
        and(eq(discountCoupons.customerId, 'cus_alice'), eq(discountCoupons.code, 'WELCOME10')),
      );
    expect(coupon).toMatchObject({ usedOrderId: order.id });
    const coupons = await alice.get('/v1/me/coupons');
    expect(coupons.body.items).toContainEqual(
      expect.objectContaining({ code: 'WELCOME10', status: 'used' }),
    );

    const [email] = await t.db.db
      .select()
      .from(emailNotifications)
      .where(eq(emailNotifications.orderId, order.id));
    const [box] = await t.db.db
      .select()
      .from(outbox)
      .where(and(eq(outbox.aggregateId, order.id), eq(outbox.type, 'payment.succeeded')));
    expect(box?.payload).toEqual({
      orderId: order.id,
      customerId: 'cus_alice',
      emailNotificationId: email?.id,
    });
  });

  it('failure then success is allowed until expiry [R-PAY-3]', async () => {
    const order = await newOrder(oliver, 'oliver@example.com');
    const failed = await pay(oliver, order.id, {
      outcome: 'failure',
      failureReason: 'insufficient_funds',
    });
    expect(failed.status).toBe(200);
    expect(failed.body).toMatchObject({ paymentStatus: 'failed', actions: { canPay: true } });
    const ok = await pay(oliver, order.id, { outcome: 'success' });
    expect(ok.body.paymentStatus).toBe('paid');
    expect(ok.body.paymentAttempts.map((a: { outcome: string }) => a.outcome)).toEqual([
      'failure',
      'success',
    ]);
  });

  it('rejects paying twice with ORDER_NOT_PAYABLE', async () => {
    const order = await newOrder(oliver, 'oliver@example.com');
    expect((await pay(oliver, order.id, { outcome: 'success' })).status).toBe(200);
    const again = await pay(oliver, order.id, { outcome: 'success' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ORDER_NOT_PAYABLE');
  });

  it('rejects payment at/after expiresAt even if no expiry job ran [R-PAY-2]', async () => {
    const order = await newOrder(oliver, 'oliver@example.com');
    const start = t.clock.now();
    t.clock.set(new Date(order.expiresAt));
    try {
      const res = await pay(oliver, order.id, { outcome: 'success' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ORDER_EXPIRED');
    } finally {
      t.clock.set(start);
    }
  });

  it('parallel success payments with different keys → exactly one wins', async () => {
    const order = await newOrder(oliver, 'oliver@example.com');
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => pay(oliver, order.id, { outcome: 'success' })),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    const attempts = await t.db.db
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.orderId, order.id));
    expect(attempts).toHaveLength(1);
  });

  it('replays the same key without a second attempt [R-PAY-4]', async () => {
    const order = await newOrder(oliver, 'oliver@example.com');
    const key = randomUUID();
    expect((await pay(oliver, order.id, { outcome: 'failure' }, key)).status).toBe(200);
    const replay = await pay(oliver, order.id, { outcome: 'failure' }, key);
    expect(replay.status).toBe(200);
    expect(replay.body.paymentAttempts).toHaveLength(1);
    const reused = await pay(oliver, order.id, { outcome: 'success' }, key);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('rolls back the whole payment if the coupon was consumed by another order [R-CPN-5]', async () => {
    // Coupons are validated at creation but consumed on payment: two pending orders may hold one.
    const first = await newOrder(alice, 'alice@example.com', 'FURN20', 'prd_floor_lamp');
    const second = await newOrder(alice, 'alice@example.com', 'FURN20', 'prd_floor_lamp');
    expect((await pay(alice, first.id, { outcome: 'success' })).status).toBe(200);
    const completed = await completedOf('cus_alice');

    const res = await pay(alice, second.id, { outcome: 'success' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COUPON_ALREADY_USED');
    const after = orderDetailSchema.parse((await alice.get(`/v1/orders/${second.id}`)).body);
    expect(after).toMatchObject({ paymentStatus: 'awaiting_payment', paymentAttempts: [] });
    expect(await completedOf('cus_alice')).toBe(completed);
  });

  it("404s another customer's order", async () => {
    const order = await newOrder(alice, 'alice@example.com');
    const res = await pay(oliver, order.id, { outcome: 'success' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ORDER_NOT_FOUND');
  });
});

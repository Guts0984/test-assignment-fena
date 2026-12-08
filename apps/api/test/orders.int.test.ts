import { randomUUID } from 'node:crypto';
import {
  orderDetailSchema,
  orderListResponseSchema,
  quoteSchema,
  type OrderDetail,
} from '@fena/api-schema';
import { discountCoupons, orderEvents, orderItems, orders, outbox, products } from '@fena/db';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signIn } from './support/session.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Session = Awaited<ReturnType<typeof signIn>>;
type Item = { readonly productId: string; readonly quantity: number };

const ALICE = 'alice@example.com'; // GB / GBP: WELCOME10 (all), FURN20 (furniture), OLD15 (expired)
const LIAM = 'liam@example.ie'; // IE / EUR: ELEC15 (electronics), IRL5 (all)

describe('orders: quote, create, read', () => {
  let t: TestApp;
  let alice: Session;
  let liam: Session;

  beforeAll(async () => {
    t = await createTestApp();
    await t.seed();
    alice = await signIn(t, ALICE);
    liam = await signIn(t, LIAM);
  });
  afterAll(async () => {
    await t.close();
  });

  const stockOf = async (id: string): Promise<number> => {
    const [row] = await t.db.db
      .select({ inStock: products.inStock })
      .from(products)
      .where(eq(products.id, id));
    if (row === undefined) throw new Error(`no product ${id}`);
    return row.inStock;
  };
  const setStock = (id: string, inStock: number) =>
    t.db.db.update(products).set({ inStock }).where(eq(products.id, id));
  const orderCount = async (): Promise<number> => {
    const [row] = await t.db.db.select({ n: sql<number>`count(*)::int` }).from(orders);
    return row?.n ?? 0;
  };

  const quote = (s: Session, items: readonly Item[], couponCode?: string) =>
    s.post('/v1/orders/quote', couponCode === undefined ? { items } : { items, couponCode });

  const create = (
    s: Session,
    body: { email: string; items: readonly Item[]; couponCode?: string },
    key: string = randomUUID(),
  ) => s.post('/v1/orders', body, { 'Idempotency-Key': key });

  const created = async (
    s: Session,
    body: { email: string; items: readonly Item[]; couponCode?: string },
  ): Promise<OrderDetail> => {
    const res = await create(s, body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return orderDetailSchema.parse(res.body);
  };

  beforeEach(async () => {
    // Plenty of stock unless a test says otherwise.
    await setStock('prd_oak_sofa', 50);
    await setStock('prd_headphones', 50);
  });

  describe('POST /v1/orders/quote', () => {
    it('prices the worked example (GB, FURN20 on furniture only) [R-CALC, §7]', async () => {
      const res = await quote(
        alice,
        [
          { productId: 'prd_oak_sofa', quantity: 1 },
          { productId: 'prd_headphones', quantity: 2 },
        ],
        'furn20',
      );
      expect(res.status).toBe(200);
      const q = quoteSchema.parse(res.body);
      expect(q).toMatchObject({
        currency: 'GBP',
        deliveryCountry: 'GB',
        vatRateBp: 2000,
        subtotalMinor: 74000,
        discountMinor: 10000,
        vatMinor: 12800,
        totalMinor: 76800,
        coupon: { status: 'applied', code: 'FURN20', discountPercentage: 20 },
        warnings: [],
      });
      expect(q.lines.map((l) => [l.productId, l.couponApplied, l.totalMinor])).toEqual([
        ['prd_oak_sofa', true, 48000],
        ['prd_headphones', false, 28800],
      ]);
    });

    it('reports a rejected coupon with its reason and prices without it', async () => {
      const q = quoteSchema.parse(
        (await quote(alice, [{ productId: 'prd_oak_sofa', quantity: 1 }], 'OLD15')).body,
      );
      expect(q.coupon).toEqual({ status: 'rejected', code: 'OLD15', reason: 'COUPON_EXPIRED' });
      expect(q.discountMinor).toBe(0);
    });

    it('returns stock problems as warnings and has no side effects', async () => {
      const before = { orders: await orderCount(), stock: await stockOf('prd_bookshelf') };
      const q = quoteSchema.parse(
        (await quote(alice, [{ productId: 'prd_bookshelf', quantity: 2 }])).body,
      );
      expect(q.warnings).toEqual([
        { code: 'INSUFFICIENT_STOCK', productId: 'prd_bookshelf', requested: 2, available: 0 },
      ]);
      expect(await orderCount()).toBe(before.orders);
      expect(await stockOf('prd_bookshelf')).toBe(before.stock);
    });

    it.each([
      [LIAM, 'prd_desk', 422, 'PRODUCT_NOT_AVAILABLE_IN_CURRENCY'],
      [ALICE, 'prd_nope', 404, 'PRODUCT_NOT_FOUND'],
    ])('%s quoting %s → %s %s', async (email, productId, status, code) => {
      const s = email === ALICE ? alice : liam;
      const res = await quote(s, [{ productId, quantity: 1 }]);
      expect(res.status).toBe(status);
      expect(res.body.error.code).toBe(code);
    });
  });

  describe('POST /v1/orders — happy paths', () => {
    it('creates a GB/GBP order: snapshots, stock reserved, timeline, outbox, expiry', async () => {
      const stock = await stockOf('prd_oak_sofa');
      const order = await created(alice, {
        email: ALICE,
        items: [
          { productId: 'prd_oak_sofa', quantity: 1 },
          { productId: 'prd_headphones', quantity: 2 },
        ],
        couponCode: 'FURN20',
      });
      expect(order).toMatchObject({
        orderStatus: 'pending',
        paymentStatus: 'awaiting_payment',
        currency: 'GBP',
        deliveryCountry: 'GB',
        email: ALICE,
        totalMinor: 76800,
        itemCount: 3,
        coupon: { code: 'FURN20', discountPercentage: 20, category: 'furniture' },
        actions: { canPay: true, canRefund: false },
        paymentAttempts: [],
        emailNotification: null,
      });
      expect(order.number).toMatch(/^FN-\d{6}$/);
      // PAYMENT_TTL_SECONDS=8 in compose.test.yaml; times come from the fake clock.
      expect(Date.parse(order.expiresAt) - Date.parse(order.createdAt)).toBe(
        Number(process.env.PAYMENT_TTL_SECONDS ?? 600) * 1000,
      );
      expect(order.serverTime).toBe(t.clock.now().toISOString());
      expect(order.timeline.map((e) => e.type)).toEqual(['created']);
      expect(await stockOf('prd_oak_sofa')).toBe(stock - 1);

      const [box] = await t.db.db.select().from(outbox).where(eq(outbox.aggregateId, order.id));
      expect(box).toMatchObject({
        type: 'order.created',
        status: 'pending',
        payload: { orderId: order.id, customerId: 'cus_alice', expiresAt: order.expiresAt },
      });
      // The coupon is only validated here; it is consumed on successful payment [R-CPN-5].
      const [coupon] = await t.db.db
        .select()
        .from(discountCoupons)
        .where(
          and(eq(discountCoupons.customerId, 'cus_alice'), eq(discountCoupons.code, 'FURN20')),
        );
      expect(coupon?.usedAt).toBeNull();
    });

    it('creates an IE/EUR order with IE VAT and a global coupon', async () => {
      // 13900 − 5% (695) = 13205; VAT 23% = 3037.15 → 3037; total 16242.
      const order = await created(liam, {
        email: LIAM,
        items: [{ productId: 'prd_headphones', quantity: 1 }],
        couponCode: 'IRL5',
      });
      expect(order).toMatchObject({
        currency: 'EUR',
        deliveryCountry: 'IE',
        vatRateBp: 2300,
        subtotalMinor: 13900,
        discountMinor: 695,
        vatMinor: 3037,
        totalMinor: 16242,
      });
    });

    it('accepts the account email with different case and spacing [R-AUTH-2]', async () => {
      await created(alice, {
        email: '  ALICE@Example.com ',
        items: [{ productId: 'prd_charger', quantity: 1 }],
      });
    });

    it('merges duplicate product lines [R-ORD-1]', async () => {
      const order = await created(alice, {
        email: ALICE,
        items: [
          { productId: 'prd_charger', quantity: 2 },
          { productId: 'prd_charger', quantity: 3 },
        ],
      });
      expect(order.lines).toHaveLength(1);
      expect(order.lines[0]?.quantity).toBe(5);
    });

    it('allows backorder products below zero stock [R-STOCK-2]', async () => {
      await setStock('prd_linen_chair', 0);
      await created(alice, {
        email: ALICE,
        items: [{ productId: 'prd_linen_chair', quantity: 3 }],
      });
      expect(await stockOf('prd_linen_chair')).toBe(-3);
    });

    it('ignores client-supplied totals, status and owner (mass assignment)', async () => {
      const res = await alice.post(
        '/v1/orders',
        {
          email: ALICE,
          items: [{ productId: 'prd_mug', quantity: 1 }],
          totalMinor: 1,
          paymentStatus: 'paid',
          customerId: 'cus_liam',
        },
        { 'Idempotency-Key': randomUUID() },
      );
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ totalMinor: 1799, paymentStatus: 'awaiting_payment' });
      expect((await alice.get(`/v1/orders/${String(res.body.id)}`)).status).toBe(200);
    });
  });

  describe('POST /v1/orders — rejections', () => {
    const sofa = [{ productId: 'prd_oak_sofa', quantity: 1 }];

    it.each([
      ['nobody@example.com', 422, 'CUSTOMER_NOT_FOUND'],
      [LIAM, 422, 'EMAIL_MISMATCH'],
      ['not-an-email', 400, 'VALIDATION_FAILED'],
    ])('email %s → %s %s', async (email, status, code) => {
      const res = await create(alice, { email, items: sofa });
      expect(res.status).toBe(status);
      expect(res.body.error.code).toBe(code);
    });

    it.each([
      ['OLD15', 422, 'COUPON_EXPIRED'],
      ['IRL5', 422, 'COUPON_NOT_FOUND'], // Liam's coupon
      ['NOPE', 422, 'COUPON_NOT_FOUND'],
    ])('coupon %s → %s %s', async (couponCode, status, code) => {
      const res = await create(alice, { email: ALICE, items: sofa, couponCode });
      expect(res.status).toBe(status);
      expect(res.body.error.code).toBe(code);
    });

    it('rejects a category coupon when no line matches [R-CPN-3]', async () => {
      const res = await create(alice, {
        email: ALICE,
        items: [{ productId: 'prd_headphones', quantity: 1 }],
        couponCode: 'FURN20',
      });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('COUPON_NOT_APPLICABLE');
    });

    it('rejects an already used coupon [R-CPN-5]', async () => {
      const order = await created(alice, { email: ALICE, items: sofa });
      await t.db.db
        .update(discountCoupons)
        .set({ usedAt: new Date(), usedOrderId: order.id })
        .where(
          and(eq(discountCoupons.customerId, 'cus_alice'), eq(discountCoupons.code, 'WELCOME10')),
        );
      const res = await create(alice, { email: ALICE, items: sofa, couponCode: 'WELCOME10' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('COUPON_ALREADY_USED');
    });

    it('blocks out-of-stock products and reserves nothing (all or nothing)', async () => {
      await setStock('prd_bookshelf', 0);
      const sofaStock = await stockOf('prd_oak_sofa');
      const before = await orderCount();
      const res = await create(alice, {
        email: ALICE,
        items: [...sofa, { productId: 'prd_bookshelf', quantity: 1 }],
      });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'INSUFFICIENT_STOCK',
        details: { items: [{ productId: 'prd_bookshelf', requested: 1, available: 0 }] },
      });
      expect(await stockOf('prd_oak_sofa')).toBe(sofaStock);
      expect(await orderCount()).toBe(before);
    });

    it.each([
      [[], 'empty'],
      [[{ productId: 'prd_mug', quantity: 0 }], 'quantity 0'],
      [
        [
          { productId: 'prd_mug', quantity: 15 },
          { productId: 'prd_mug', quantity: 6 },
        ],
        'quantity 21 after merging',
      ],
    ])('rejects %j (%s) with INVALID_ORDER_ITEMS', async (items) => {
      const res = await create(alice, { email: ALICE, items });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_ORDER_ITEMS');
    });

    it('rejects products not sold in the customer currency', async () => {
      const res = await create(liam, {
        email: LIAM,
        items: [{ productId: 'prd_desk', quantity: 1 }],
      });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('PRODUCT_NOT_AVAILABLE_IN_CURRENCY');
    });
  });

  describe('concurrency [R-STOCK-2, R-STOCK-4]', () => {
    it('10 parallel orders for the last 3 units → exactly 3 succeed, no oversell', async () => {
      await setStock('prd_throw', 3);
      const responses = await Promise.all(
        Array.from({ length: 10 }, () =>
          create(alice, { email: ALICE, items: [{ productId: 'prd_throw', quantity: 1 }] }),
        ),
      );
      const statuses = responses.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 201)).toHaveLength(3);
      expect(statuses.filter((s) => s === 409)).toHaveLength(7);
      expect(await stockOf('prd_throw')).toBe(0);
      const [sold] = await t.db.db
        .select({ n: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int` })
        .from(orderItems)
        .where(eq(orderItems.productId, 'prd_throw'));
      expect(sold?.n).toBe(3);
    });

    it('parallel orders locking the same products in different item order never deadlock', async () => {
      const a = { productId: 'prd_oak_sofa', quantity: 1 };
      const b = { productId: 'prd_headphones', quantity: 1 };
      const responses = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          create(alice, { email: ALICE, items: i % 2 === 0 ? [a, b] : [b, a] }),
        ),
      );
      expect(responses.map((r) => r.status)).toEqual(Array(8).fill(201));
    });
  });

  describe('idempotency [R-ORD-3]', () => {
    const body = { email: ALICE, items: [{ productId: 'prd_notebook', quantity: 1 }] };

    it('replays the same order for the same key and body', async () => {
      const key = randomUUID();
      const first = await create(alice, body, key);
      const second = await create(alice, body, key);
      expect(first.status).toBe(201);
      expect(second.status).toBe(201);
      expect(second.body.id).toBe(first.body.id);
      const rows = await t.db.db
        .select()
        .from(orders)
        .where(eq(orders.id, String(first.body.id)));
      expect(rows).toHaveLength(1);
    });

    it('creates exactly one order for parallel requests with one key', async () => {
      const key = randomUUID();
      const before = await orderCount();
      const responses = await Promise.all(
        Array.from({ length: 6 }, () => create(alice, body, key)),
      );
      expect(responses.map((r) => r.status)).toEqual(Array(6).fill(201));
      expect(new Set(responses.map((r) => String(r.body.id))).size).toBe(1);
      expect(await orderCount()).toBe(before + 1);
    });

    it('rejects the same key with a different body', async () => {
      const key = randomUUID();
      expect((await create(alice, body, key)).status).toBe(201);
      const res = await create(
        alice,
        { ...body, items: [{ productId: 'prd_mug', quantity: 1 }] },
        key,
      );
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    });

    it('scopes keys per customer', async () => {
      const key = randomUUID();
      const a = await create(alice, body, key);
      const l = await create(liam, { email: LIAM, items: body.items }, key);
      expect(a.status).toBe(201);
      expect(l.status).toBe(201);
      expect(l.body.id).not.toBe(a.body.id);
    });

    it('lets a failed request be retried with the same key', async () => {
      const key = randomUUID();
      await setStock('prd_candle', 0);
      const items = [{ productId: 'prd_candle', quantity: 1 }];
      expect((await create(alice, { email: ALICE, items }, key)).status).toBe(409);
      await setStock('prd_candle', 1);
      expect((await create(alice, { email: ALICE, items }, key)).status).toBe(201);
    });

    it.each([
      [undefined, 'IDEMPOTENCY_KEY_REQUIRED'],
      ['not-a-uuid', 'VALIDATION_FAILED'],
    ])('key %s → 400 %s', async (key, code) => {
      const res = await alice.post(
        '/v1/orders',
        body,
        key === undefined ? {} : { 'Idempotency-Key': key },
      );
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe(code);
    });
  });

  describe('reading orders', () => {
    it("returns 404 for another customer's order, unknown and malformed ids (no leak)", async () => {
      const order = await created(alice, {
        email: ALICE,
        items: [{ productId: 'prd_mug', quantity: 1 }],
      });
      expect((await alice.get(`/v1/orders/${order.id}`)).status).toBe(200);
      for (const id of [order.id, randomUUID(), 'not-a-uuid', "1' OR '1'='1"]) {
        const res = await liam.get(`/v1/orders/${encodeURIComponent(id)}`);
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('ORDER_NOT_FOUND');
      }
    });

    it('lists only my orders, newest first, with cursor pagination', async () => {
      const all: string[] = [];
      let cursor: string | null = null;
      do {
        const qs: string = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
        const res = await liam.get(`/v1/orders?limit=2${qs}`);
        expect(res.status).toBe(200);
        const page = orderListResponseSchema.parse(res.body);
        all.push(...page.items.map((o) => o.id));
        cursor = page.nextCursor;
      } while (cursor !== null);
      const mine = await t.db.db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.customerId, 'cus_liam'));
      expect(all).toHaveLength(mine.length);
      expect(new Set(all)).toEqual(new Set(mine.map((r) => r.id)));
      expect(all).toEqual([...all].sort().reverse());
      // The list's item count (SQL subquery) matches the detail's (regression: it was 0).
      const [first] = orderListResponseSchema.parse(
        (await liam.get('/v1/orders?limit=1')).body,
      ).items;
      if (first === undefined) throw new Error('liam has no orders');
      const detail = await liam.get(`/v1/orders/${first.id}`);
      expect(first.itemCount).toBeGreaterThan(0);
      expect(first.itemCount).toBe(detail.body.itemCount);
    });

    it('filters by status tab', async () => {
      const order = await created(liam, {
        email: LIAM,
        items: [{ productId: 'prd_mug', quantity: 1 }],
      });
      await t.db.db.update(orders).set({ paymentStatus: 'failed' }).where(eq(orders.id, order.id));
      const awaiting = orderListResponseSchema.parse(
        (await liam.get('/v1/orders?status=awaiting_payment&limit=50')).body,
      );
      expect(awaiting.items.map((o) => o.id)).toContain(order.id);
      const paid = orderListResponseSchema.parse((await liam.get('/v1/orders?status=paid')).body);
      expect(paid.items).toEqual([]);
      expect((await liam.get('/v1/orders?status=bogus')).status).toBe(400);
    });

    it('records the created event in the timeline table', async () => {
      const order = await created(alice, {
        email: ALICE,
        items: [{ productId: 'prd_mug', quantity: 1 }],
      });
      const events = await t.db.db
        .select()
        .from(orderEvents)
        .where(eq(orderEvents.orderId, order.id));
      expect(events.map((e) => e.type)).toEqual(['created']);
    });
  });
});

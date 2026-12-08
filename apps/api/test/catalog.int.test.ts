import {
  couponListResponseSchema,
  productListResponseSchema,
  productViewSchema,
} from '@fena/api-schema';
import { products } from '@fena/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signIn } from './support/session.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Session = Awaited<ReturnType<typeof signIn>>;

describe('catalogue & coupons API', () => {
  let t: TestApp;
  let alice: Session; // GB / GBP
  let liam: Session; // IE / EUR
  let sophie: Session; // GB / EUR (country ≠ currency region)
  let ciara: Session; // IE / GBP

  beforeAll(async () => {
    t = await createTestApp();
    await t.seed();
    alice = await signIn(t, 'alice@example.com');
    liam = await signIn(t, 'liam@example.ie');
    sophie = await signIn(t, 'sophie@example.com');
    ciara = await signIn(t, 'ciara@example.ie');
  });
  afterAll(async () => {
    await t.close();
  });

  const product = async (s: Session, id: string) => {
    const res = await s.get(`/v1/products/${id}`);
    expect(res.status).toBe(200);
    return productViewSchema.parse(res.body);
  };

  const allProducts = async (s: Session, query = '') => {
    const items: unknown[] = [];
    let cursor: string | null = null;
    do {
      const qs: string = cursor === null ? query : `${query}&cursor=${encodeURIComponent(cursor)}`;
      const res = await s.get(`/v1/products?limit=7${qs}`);
      expect(res.status).toBe(200);
      const page = productListResponseSchema.parse(res.body);
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor !== null);
    return productListResponseSchema.shape.items.parse(items);
  };

  describe('currency and VAT resolution [R-PRICE-2, R-VAT-1]', () => {
    it('prices in the customer currency with delivery-country VAT', async () => {
      expect(await product(alice, 'prd_oak_sofa')).toMatchObject({
        currency: 'GBP',
        unitPriceMinor: 50000,
        unitPriceInclVatMinor: 60000,
      });
      expect(await product(liam, 'prd_oak_sofa')).toMatchObject({
        currency: 'EUR',
        unitPriceMinor: 58000,
        unitPriceInclVatMinor: 71340,
      });
      // Currency follows orderCurrency, VAT follows delivery country.
      expect(await product(sophie, 'prd_oak_sofa')).toMatchObject({
        currency: 'EUR',
        unitPriceMinor: 58000,
        unitPriceInclVatMinor: 69600,
      });
      expect(await product(ciara, 'prd_oak_sofa')).toMatchObject({
        currency: 'GBP',
        unitPriceInclVatMinor: 61500,
      });
    });

    it('marks products without a price in the customer currency as not sold', async () => {
      expect(await product(liam, 'prd_desk')).toMatchObject({
        unitPriceMinor: null,
        unitPriceInclVatMinor: null,
        stock: { availability: 'not_sold_in_currency', remaining: null },
      });
      expect((await product(alice, 'prd_desk')).stock.availability).toBe('available');
      expect((await product(alice, 'prd_bed_frame')).stock.availability).toBe(
        'not_sold_in_currency',
      );
    });

    it('never exposes the other currency price list', async () => {
      const res = await alice.get('/v1/products/prd_oak_sofa');
      expect(JSON.stringify(res.body)).not.toContain('58000');
      expect(Object.keys(res.body as object).sort()).toEqual(
        Object.keys(productViewSchema.shape).sort(),
      );
    });
  });

  describe('availability flags [R-STOCK-1]', () => {
    it.each([
      ['prd_oak_sofa', 'available', 6],
      ['prd_walnut_table', 'low_stock', 3],
      ['prd_candle', 'low_stock', 1],
      ['prd_linen_chair', 'backorder', null],
      ['prd_bookshelf', 'out_of_stock', 0],
    ] as const)('%s → %s (remaining %s)', async (id, availability, remaining) => {
      expect((await product(alice, id)).stock).toEqual({ availability, remaining });
    });

    it('reflects live stock, not a cached value', async () => {
      await t.db.db.update(products).set({ inStock: 2 }).where(eq(products.id, 'prd_floor_lamp'));
      expect((await product(alice, 'prd_floor_lamp')).stock).toEqual({
        availability: 'low_stock',
        remaining: 2,
      });
      await t.db.db.update(products).set({ inStock: 25 }).where(eq(products.id, 'prd_floor_lamp'));
    });
  });

  describe('listing, search, category, pagination', () => {
    it('pages through every product exactly once, ordered by name', async () => {
      const items = await allProducts(alice);
      expect(items).toHaveLength(20);
      expect(new Set(items.map((p) => p.id)).size).toBe(20);
      const names = items.map((p) => p.name);
      expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    });

    it('returns nextCursor null on the last page', async () => {
      const res = await alice.get('/v1/products?limit=50');
      expect(res.body.nextCursor).toBeNull();
      expect(res.body.items).toHaveLength(20);
    });

    it('filters by category, including uncategorised', async () => {
      const furniture = await allProducts(alice, '&category=furniture');
      expect(furniture).toHaveLength(7);
      expect(furniture.every((p) => p.category === 'furniture')).toBe(true);
      const none = await allProducts(alice, '&category=none');
      expect(none.map((p) => p.id).sort()).toEqual(
        ['prd_candle', 'prd_giftcard', 'prd_mug', 'prd_notebook', 'prd_throw'].sort(),
      );
    });

    it('searches name and description, case-insensitively', async () => {
      expect((await allProducts(alice, '&search=OAK')).map((p) => p.id)).toEqual(['prd_oak_sofa']);
      // "walnut" is in one name and one description.
      expect((await allProducts(alice, '&search=walnut')).map((p) => p.id).sort()).toEqual([
        'prd_speaker',
        'prd_walnut_table',
      ]);
      expect(await allProducts(alice, '&search=walnut&category=electronics')).toHaveLength(1);
    });

    it('treats LIKE wildcards and SQL in search as literal text', async () => {
      for (const search of ['%', '_', "' OR 1=1 --", '\\']) {
        const res = await alice.get(`/v1/products?search=${encodeURIComponent(search)}`);
        expect(res.status).toBe(200);
        expect(res.body.items).toEqual([]);
      }
    });

    it.each([
      ['limit=0'],
      ['limit=51'],
      ['limit=-1'],
      ['limit=abc'],
      ['category=toys'],
      ['cursor=not-a-cursor'],
      [`cursor=${Buffer.from('{"name":1}').toString('base64url')}`],
      [`search=${'x'.repeat(101)}`],
      // NUL bytes: Postgres rejects them (22021) — must be a 400, never a 500 (audit H1).
      ['search=a%00b'],
      [`cursor=${Buffer.from('{"name":"a\\u0000","id":"prd_x"}').toString('base64url')}`],
    ])('rejects %s with 400 VALIDATION_FAILED', async (qs) => {
      const res = await alice.get(`/v1/products?${qs}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('rejects NUL bytes in quote product ids and coupon codes with 400', async () => {
      for (const body of [
        { items: [{ productId: 'prd_\u0000mug', quantity: 1 }] },
        { items: [{ productId: 'prd_mug', quantity: 1 }], couponCode: 'FURN\u000020' },
      ]) {
        const res = await alice.post('/v1/orders/quote', body);
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_FAILED');
      }
    });

    it('404s an unknown product', async () => {
      const res = await alice.get('/v1/products/prd_nope');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('PRODUCT_NOT_FOUND');
    });

    it('requires a session', async () => {
      expect((await t.api().get('/v1/products')).status).toBe(401);
      expect((await t.api().get('/v1/me/coupons')).status).toBe(401);
    });
  });

  describe('my coupons [R-CPN-7]', () => {
    it('lists only my coupons with their status', async () => {
      const res = await alice.get('/v1/me/coupons');
      expect(res.status).toBe(200);
      const { items } = couponListResponseSchema.parse(res.body);
      expect(items).toEqual([
        { code: 'FURN20', discountPercentage: 20, category: 'furniture', status: 'available' },
        { code: 'OLD15', discountPercentage: 15, category: null, status: 'expired' },
        { code: 'WELCOME10', discountPercentage: 10, category: null, status: 'available' },
      ]);
      const liamCodes = couponListResponseSchema.parse((await liam.get('/v1/me/coupons')).body);
      expect(liamCodes.items.map((c) => c.code)).not.toContain('WELCOME10');
    });
    // "used" after payment is covered end-to-end in payments.int.test.ts (Block 9).
  });
});

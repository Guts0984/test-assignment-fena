import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { customers, discountCoupons, orders, products } from '../src/schema/index.js';
import { createTestDb, type TestDb } from '../src/testing/test-db.js';

/** Postgres error code of a rejected statement (drizzle wraps the pg error as `cause`). */
const pgCode = async (promise: Promise<unknown>): Promise<string | undefined> => {
  try {
    await promise;
    return undefined;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code ?? (error as { code?: string }).code;
  }
};

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';

const aProduct = (overrides: Partial<typeof products.$inferInsert> = {}) => ({
  id: 'prd_test',
  name: 'Test',
  shortDescription: 'Test product',
  inStock: 1,
  allowSellingWhenOutOfStock: false,
  category: null,
  priceGbpMinor: 100,
  priceEurMinor: 120,
  ...overrides,
});

describe('database constraints (last line of defence)', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb();
    await t.db.insert(customers).values({
      id: 'cus_t',
      name: 'T',
      email: 'Test@Example.com',
      passwordHash: 'x',
      deliveryCountry: 'GB',
      orderCurrency: 'GBP',
    });
  });
  afterAll(async () => {
    await t.drop();
  });

  it('rejects a negative price', async () => {
    expect(await pgCode(t.db.insert(products).values(aProduct({ priceGbpMinor: -1 })))).toBe(
      CHECK_VIOLATION,
    );
  });

  it('rejects negative stock unless the product allows backorders [R-STOCK-2]', async () => {
    expect(await pgCode(t.db.insert(products).values(aProduct({ inStock: -1 })))).toBe(
      CHECK_VIOLATION,
    );
    expect(
      await pgCode(
        t.db
          .insert(products)
          .values(aProduct({ id: 'prd_backorder', inStock: -3, allowSellingWhenOutOfStock: true })),
      ),
    ).toBeUndefined();
  });

  it.each([0, 101])('rejects a coupon percentage of %i', async (pct) => {
    expect(
      await pgCode(
        t.db.insert(discountCoupons).values({
          customerId: 'cus_t',
          code: `BAD${pct}`,
          discountPercentage: pct,
        }),
      ),
    ).toBe(CHECK_VIOLATION);
  });

  it('treats customer emails case-insensitively (citext unique)', async () => {
    expect(
      await pgCode(
        t.db.insert(customers).values({
          id: 'cus_t2',
          name: 'T2',
          email: 'test@example.COM',
          passwordHash: 'x',
          deliveryCountry: 'IE',
          orderCurrency: 'EUR',
        }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it('rejects an order whose total ≠ subtotal − discount + vat [R-CALC-3]', async () => {
    expect(
      await pgCode(
        t.db.insert(orders).values({
          customerId: 'cus_t',
          email: 'test@example.com',
          deliveryCountry: 'GB',
          currency: 'GBP',
          vatRateBp: 2000,
          subtotalMinor: 1000,
          discountMinor: 0,
          vatMinor: 200,
          totalMinor: 1100,
          orderStatus: 'pending',
          paymentStatus: 'awaiting_payment',
          expiresAt: new Date('2030-01-01T00:00:00Z'),
        }),
      ),
    ).toBe(CHECK_VIOLATION);
  });
});

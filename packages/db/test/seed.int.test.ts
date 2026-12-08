import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { customers, discountCoupons, products } from '../src/schema/index.js';
import { seed } from '../src/seed/seed.js';
import { createTestDb, type TestDb } from '../src/testing/test-db.js';

const hash = '$argon2id$v=19$m=19456,t=2,p=1$dGVzdHNhbHQ$dGVzdGhhc2g';

const counts = async (t: TestDb) => {
  const result = await t.db.execute<{ c: number; p: number; k: number }>(sql`
    select (select count(*) from customers)::int as c,
           (select count(*) from products)::int as p,
           (select count(*) from discount_coupons)::int as k`);
  return result.rows[0];
};

describe('seed', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.drop();
  });

  it('inserts the dataset from docs/db.md', async () => {
    await seed(t.db, { passwordHash: hash, reset: false });
    expect(await counts(t)).toEqual({ c: 8, p: 20, k: 10 });
  });

  it('is idempotent: a second run leaves the same counts', async () => {
    await seed(t.db, { passwordHash: hash, reset: false });
    expect(await counts(t)).toEqual({ c: 8, p: 20, k: 10 });
  });

  it('keeps live stock and counters on a normal re-run', async () => {
    await t.db.update(products).set({ inStock: 1 }).where(eq(products.id, 'prd_oak_sofa'));
    await t.db
      .update(customers)
      .set({ completedOrdersCount: 99 })
      .where(eq(customers.id, 'cus_alice'));

    await seed(t.db, { passwordHash: hash, reset: false });

    const [sofa] = await t.db.select().from(products).where(eq(products.id, 'prd_oak_sofa'));
    const [alice] = await t.db.select().from(customers).where(eq(customers.id, 'cus_alice'));
    expect(sofa?.inStock).toBe(1);
    expect(alice?.completedOrdersCount).toBe(99);
  });

  it('restores stock, counters and unused coupons with reset', async () => {
    await seed(t.db, { passwordHash: hash, reset: true });

    const [sofa] = await t.db.select().from(products).where(eq(products.id, 'prd_oak_sofa'));
    const [alice] = await t.db.select().from(customers).where(eq(customers.id, 'cus_alice'));
    const used = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from discount_coupons where used_at is not null`,
    );
    expect(sofa?.inStock).toBe(6);
    expect(alice?.completedOrdersCount).toBe(3);
    expect(used.rows[0]?.n).toBe(0);
    expect(await counts(t)).toEqual({ c: 8, p: 20, k: 10 });
  });

  it('stores coupon codes upper-case and prices as nullable minor units', async () => {
    const [desk] = await t.db.select().from(products).where(eq(products.id, 'prd_desk'));
    const codes = await t.db
      .select({ code: discountCoupons.code })
      .from(discountCoupons)
      .where(eq(discountCoupons.customerId, 'cus_liam'));
    expect(desk?.priceGbpMinor).toBe(39900);
    expect(desk?.priceEurMinor).toBeNull();
    expect(codes.map((c) => c.code).sort()).toEqual(['ELEC15', 'IRL5']);
  });
});

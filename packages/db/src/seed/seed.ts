import { getTableColumns, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { Db } from '../client.js';
import { customers, discountCoupons, products } from '../schema/index.js';
import { seedCustomers, seedProducts, type SeedCustomer, type SeedProduct } from './data.js';

export type SeedOptions = {
  /** Argon2id hash of the demo password (hashing lives at the edge). */
  readonly passwordHash: string;
  /** true → wipe orders & side tables and restore seed stock/counters/coupons. */
  readonly reset: boolean;
};

export type SeedCounts = {
  readonly customers: number;
  readonly products: number;
  readonly coupons: number;
};

const toCustomerRow = (customer: SeedCustomer, passwordHash: string) => {
  const { discountCoupons: _coupons, ...fields } = customer;
  return { ...fields, passwordHash };
};

const toCouponRows = (customer: SeedCustomer) =>
  customer.discountCoupons.map((c) => ({
    customerId: customer.id,
    code: c.code.toUpperCase(),
    discountPercentage: c.discountPercentage,
    category: c.category,
    expired: c.expired,
  }));

const toProductRow = (product: SeedProduct) => {
  const { priceList, ...fields } = product;
  return {
    ...fields,
    priceGbpMinor: priceList.gbpMinor ?? null,
    priceEurMinor: priceList.eurMinor ?? null,
  };
};

/** `ON CONFLICT DO UPDATE SET` for every column except the key and created_at. */
const overwriteAll = (table: PgTable) =>
  Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([, column]) => !column.primary && column.name !== 'created_at')
      .map(([key, column]) => [key, sql.raw(`excluded.${column.name}`)]),
  );

/**
 * Idempotent seed: upsert by natural key. Without `reset`, existing rows are left
 * untouched so a restart never rewinds live stock, counters or used coupons.
 */
export const seed = async (db: Db, { passwordHash, reset }: SeedOptions): Promise<SeedCounts> =>
  db.transaction(async (tx) => {
    const customerRows = seedCustomers.map((c) => toCustomerRow(c, passwordHash));
    const productRows = seedProducts.map(toProductRow);
    const couponRows = seedCustomers.flatMap(toCouponRows);

    if (reset) {
      // CASCADE reaches every order child table and coupons (used_order_id FK); all re-seeded below.
      await tx.execute(sql`TRUNCATE orders, outbox, idempotency_keys, discount_coupons CASCADE`);
      await tx
        .insert(customers)
        .values(customerRows)
        .onConflictDoUpdate({ target: customers.id, set: overwriteAll(customers) });
      await tx
        .insert(products)
        .values(productRows)
        .onConflictDoUpdate({ target: products.id, set: overwriteAll(products) });
    } else {
      await tx.insert(customers).values(customerRows).onConflictDoNothing({ target: customers.id });
      await tx.insert(products).values(productRows).onConflictDoNothing({ target: products.id });
    }

    await tx
      .insert(discountCoupons)
      .values(couponRows)
      .onConflictDoNothing({ target: [discountCoupons.customerId, discountCoupons.code] });

    return {
      customers: customerRows.length,
      products: productRows.length,
      coupons: couponRows.length,
    };
  });

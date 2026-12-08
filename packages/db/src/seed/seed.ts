import { sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { customers, discountCoupons, products } from '../schema/index.js';
import { seedCustomers, seedProducts } from './data.js';
import { toCouponRows, toCustomerRow, toProductRow } from './rows.js';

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

const excluded = (column: string) => sql.raw(`excluded.${column}`);

/**
 * Idempotent seed: upsert by natural key. Without `reset`, existing rows are left
 * untouched so a restart never rewinds live stock, counters or used coupons.
 */
export const seed = async (db: Db, { passwordHash, reset }: SeedOptions): Promise<SeedCounts> =>
  db.transaction(async (tx) => {
    if (reset) {
      // CASCADE reaches every order child table and coupons (used_order_id FK); all re-seeded below.
      await tx.execute(sql`TRUNCATE orders, outbox, idempotency_keys, discount_coupons CASCADE`);
    }

    const customerRows = seedCustomers.map((c) => toCustomerRow(c, passwordHash));
    const productRows = seedProducts.map(toProductRow);
    const couponRows = seedCustomers.flatMap(toCouponRows);

    if (reset) {
      await tx
        .insert(customers)
        .values(customerRows)
        .onConflictDoUpdate({
          target: customers.id,
          set: {
            name: excluded('name'),
            email: excluded('email'),
            passwordHash: excluded('password_hash'),
            deliveryCountry: excluded('delivery_country'),
            orderCurrency: excluded('order_currency'),
            completedOrdersCount: excluded('completed_orders_count'),
            abandonedOrdersCount: excluded('abandoned_orders_count'),
            updatedAt: sql`now()`,
          },
        });
      await tx
        .insert(products)
        .values(productRows)
        .onConflictDoUpdate({
          target: products.id,
          set: {
            name: excluded('name'),
            shortDescription: excluded('short_description'),
            inStock: excluded('in_stock'),
            allowSellingWhenOutOfStock: excluded('allow_selling_when_out_of_stock'),
            category: excluded('category'),
            priceGbpMinor: excluded('price_gbp_minor'),
            priceEurMinor: excluded('price_eur_minor'),
            updatedAt: sql`now()`,
          },
        });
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

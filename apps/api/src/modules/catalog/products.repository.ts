import { type Executor, products } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from '@fena/db';
import { DatabaseService } from '../../infra/database/database.service.js';

/** Escape LIKE wildcards so user input matches literally. */
const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

export type ProductRow = typeof products.$inferSelect;

export type ProductFilter = {
  readonly search?: string | undefined;
  readonly category?: 'furniture' | 'electronics' | 'none' | undefined;
  /** Keyset position: rows strictly after (name, id). */
  readonly after?: { readonly name: string; readonly id: string } | undefined;
  readonly limit: number;
};

@Injectable()
export class ProductsRepository {
  constructor(private readonly database: DatabaseService) {}

  /** Ordered by (name, id); returns up to `limit` rows. */
  async list(filter: ProductFilter, tx: Executor = this.database.db): Promise<ProductRow[]> {
    const conditions: SQL[] = [];
    if (filter.search !== undefined && filter.search !== '') {
      const pattern = `%${escapeLike(filter.search)}%`;
      const match = or(ilike(products.name, pattern), ilike(products.shortDescription, pattern));
      if (match !== undefined) conditions.push(match);
    }
    if (filter.category === 'none') conditions.push(isNull(products.category));
    else if (filter.category !== undefined) conditions.push(eq(products.category, filter.category));
    if (filter.after !== undefined) {
      conditions.push(
        sql`(${products.name}, ${products.id}) > (${filter.after.name}, ${filter.after.id})`,
      );
    }
    return tx
      .select()
      .from(products)
      .where(and(...conditions))
      .orderBy(asc(products.name), asc(products.id))
      .limit(filter.limit);
  }

  async findById(id: string, tx: Executor = this.database.db): Promise<ProductRow | null> {
    const [row] = await tx.select().from(products).where(eq(products.id, id)).limit(1);
    return row ?? null;
  }

  async findByIds(ids: readonly string[], tx: Executor = this.database.db): Promise<ProductRow[]> {
    if (ids.length === 0) return [];
    return tx
      .select()
      .from(products)
      .where(inArray(products.id, [...ids]));
  }

  /** Row locks in ascending id order, so concurrent orders never deadlock [R-STOCK-4]. */
  async lockByIds(ids: readonly string[], tx: Tx): Promise<ProductRow[]> {
    if (ids.length === 0) return [];
    return tx
      .select()
      .from(products)
      .where(inArray(products.id, [...ids]))
      .orderBy(asc(products.id))
      .for('update');
  }

  /**
   * Atomic conditional decrement [R-STOCK-2]: false if the stock isn't there (and the
   * product isn't backorderable). The DB CHECK constraint backs this up.
   */
  async reserve(id: string, quantity: number, tx: Tx): Promise<boolean> {
    const rows = await tx
      .update(products)
      .set({ inStock: sql`${products.inStock} - ${quantity}`, updatedAt: sql`now()` })
      .where(
        and(
          eq(products.id, id),
          or(
            sql`${products.inStock} >= ${quantity}`,
            eq(products.allowSellingWhenOutOfStock, true),
          ),
        ),
      )
      .returning({ id: products.id });
    return rows.length === 1;
  }
}

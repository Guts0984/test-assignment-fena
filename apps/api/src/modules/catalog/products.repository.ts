import { type Executor, products } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { escapeLike } from '../../common/pagination/cursor.js';
import { DatabaseService } from '../../infra/database/database.service.js';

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
}

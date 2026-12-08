import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { updatedAt } from './columns.js';
import { productCategory } from './enums.js';

/** Existing product data (`prd_*` ids). Prices are ex-VAT minor units, per currency. */
export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    shortDescription: text('short_description').notNull(),
    inStock: integer('in_stock').notNull(),
    allowSellingWhenOutOfStock: boolean('allow_selling_when_out_of_stock').notNull(),
    category: productCategory('category'),
    priceGbpMinor: integer('price_gbp_minor'),
    priceEurMinor: integer('price_eur_minor'),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('products_price_gbp_minor_check', sql`${t.priceGbpMinor} >= 0`),
    check('products_price_eur_minor_check', sql`${t.priceEurMinor} >= 0`),
    // DB-level oversell guard: negative stock only for backorderable products [R-STOCK-2].
    check('products_in_stock_check', sql`${t.inStock} >= 0 OR ${t.allowSellingWhenOutOfStock}`),
    index('products_search_idx').using(
      'gin',
      sql`to_tsvector('simple', ${t.name} || ' ' || ${t.shortDescription})`,
    ),
    index('products_category_idx').on(t.category),
  ],
);

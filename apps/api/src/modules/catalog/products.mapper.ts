import type { ProductView } from '@fena/api-schema';
import { catalogEntry, type Market, type Product, productId } from '@fena/domain';
import type { ProductRow } from './products.repository.js';

export const toDomainProduct = (row: ProductRow): Product => ({
  id: productId(row.id),
  name: row.name,
  category: row.category,
  inStock: row.inStock,
  allowSellingWhenOutOfStock: row.allowSellingWhenOutOfStock,
  priceGbpMinor: row.priceGbpMinor,
  priceEurMinor: row.priceEurMinor,
});

/** Product as one customer sees it (their currency, their VAT) — never raw price lists. */
export const toProductView = (row: ProductRow, market: Market): ProductView => {
  const entry = catalogEntry(toDomainProduct(row), market);
  return {
    id: row.id,
    name: row.name,
    shortDescription: row.shortDescription,
    category: row.category,
    currency: market.currency,
    unitPriceMinor: entry.unitPriceMinor,
    unitPriceInclVatMinor: entry.unitPriceInclVatMinor,
    stock: { availability: entry.availability, remaining: entry.remaining },
  };
};

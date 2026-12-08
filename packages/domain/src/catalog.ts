import type { Minor } from './money.js';
import type { Currency, ProductCategory } from './market.js';
import type { ProductId } from './ids.js';

export type Product = {
  readonly id: ProductId;
  readonly name: string;
  readonly category: ProductCategory;
  readonly inStock: number;
  readonly allowSellingWhenOutOfStock: boolean;
  readonly priceGbpMinor: Minor | null;
  readonly priceEurMinor: Minor | null;
};

export type Availability =
  'available' | 'low_stock' | 'backorder' | 'out_of_stock' | 'not_sold_in_currency';

export const LOW_STOCK_THRESHOLD = 5;

/** Ex-VAT unit price in the customer's currency, or null if not sold in it [R-PRICE-2]. */
export const priceFor = (product: Product, currency: Currency): Minor | null =>
  currency === 'GBP' ? product.priceGbpMinor : product.priceEurMinor;

/** Catalogue label [R-STOCK-1] (+ unpriced products [R-PRICE-2]). */
export const availabilityOf = (product: Product, currency: Currency): Availability => {
  if (priceFor(product, currency) === null) return 'not_sold_in_currency';
  if (product.inStock >= LOW_STOCK_THRESHOLD) return 'available';
  if (product.inStock >= 1) return 'low_stock';
  return product.allowSellingWhenOutOfStock ? 'backorder' : 'out_of_stock';
};

/** Whether `quantity` can be reserved now [R-STOCK-2]; the DB re-checks atomically. */
export const canReserve = (product: Product, quantity: number): boolean =>
  product.allowSellingWhenOutOfStock || product.inStock >= quantity;

export const isPurchasable = (availability: Availability): boolean =>
  availability !== 'out_of_stock' && availability !== 'not_sold_in_currency';

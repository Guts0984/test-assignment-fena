import { basisPointsOf, type Minor } from './money.js';
import type { Currency, DeliveryCountry, ProductCategory } from './market.js';
import { vatRateBp } from './vat.js';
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

export const AVAILABILITIES = [
  'available',
  'low_stock',
  'backorder',
  'out_of_stock',
  'not_sold_in_currency',
] as const;
export type Availability = (typeof AVAILABILITIES)[number];

const LOW_STOCK_THRESHOLD = 5;

const PRICE_FIELD = {
  GBP: 'priceGbpMinor',
  EUR: 'priceEurMinor',
} as const satisfies Record<Currency, keyof Product>;

/** Ex-VAT unit price in the customer's currency, or null if not sold in it [R-PRICE-2]. */
export const priceFor = (product: Product, currency: Currency): Minor | null =>
  product[PRICE_FIELD[currency]];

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

/** Units the customer can buy now: null = unbounded (backorder) or not sold. */
const remainingFor = (product: Product, availability: Availability): number | null => {
  switch (availability) {
    case 'available':
    case 'low_stock':
      return product.inStock;
    case 'out_of_stock':
      return 0;
    case 'backorder':
    case 'not_sold_in_currency':
      return null;
  }
};

export type Market = { readonly currency: Currency; readonly deliveryCountry: DeliveryCountry };

export type CatalogEntry = {
  readonly unitPriceMinor: Minor | null;
  /** Indicative unit price incl. VAT; order totals apply VAT per line after discounts. */
  readonly unitPriceInclVatMinor: Minor | null;
  readonly availability: Availability;
  /** Units the customer can buy now: null = unbounded (backorder) or not sold. */
  readonly remaining: number | null;
};

/**
 * What one customer sees for a product: price in their currency, VAT of their delivery
 * country, availability label [R-PRICE-2, R-VAT-1, R-STOCK-1] (assumption A20).
 */
export const catalogEntry = (product: Product, market: Market): CatalogEntry => {
  const unitPriceMinor = priceFor(product, market.currency);
  const availability = availabilityOf(product, market.currency);
  return {
    unitPriceMinor,
    unitPriceInclVatMinor:
      unitPriceMinor === null
        ? null
        : unitPriceMinor + basisPointsOf(unitPriceMinor, vatRateBp(market.deliveryCountry)),
    availability,
    remaining: remainingFor(product, availability),
  };
};

export type StockShortfall = {
  readonly productId: ProductId;
  readonly requested: number;
  /** Units that could be reserved now (never negative). */
  readonly available: number;
};

/**
 * Lines that cannot be reserved right now [R-STOCK-2]. Used as soft warnings in the
 * quote and, on rows locked FOR UPDATE, as the creation-time check.
 */
export const stockShortfalls = (
  products: readonly Product[],
  items: readonly { readonly productId: ProductId; readonly quantity: number }[],
): readonly StockShortfall[] =>
  items.flatMap((item) => {
    const product = products.find((p) => p.id === item.productId);
    return product === undefined || canReserve(product, item.quantity)
      ? []
      : [
          {
            productId: item.productId,
            requested: item.quantity,
            available: Math.max(product.inStock, 0),
          },
        ];
  });

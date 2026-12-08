import { describe, expect, it } from 'vitest';
import { aProduct } from '../test/builders.js';
import {
  availabilityOf,
  canReserve,
  catalogEntry,
  isPurchasable,
  priceFor,
  stockShortfalls,
} from './catalog.js';
import { productId } from './ids.js';

describe('priceFor [R-PRICE-2]', () => {
  it('picks the price list entry of the customer currency', () => {
    const p = aProduct({ priceGbpMinor: 1000, priceEurMinor: 1200 });
    expect(priceFor(p, 'GBP')).toBe(1000);
    expect(priceFor(p, 'EUR')).toBe(1200);
  });

  it('is null when the product is not sold in that currency', () => {
    expect(priceFor(aProduct({ priceEurMinor: null }), 'EUR')).toBeNull();
  });
});

describe('availabilityOf [R-STOCK-1]', () => {
  it.each([
    { inStock: 6, backorder: false, expected: 'available' },
    { inStock: 5, backorder: false, expected: 'available' },
    { inStock: 4, backorder: false, expected: 'low_stock' },
    { inStock: 1, backorder: false, expected: 'low_stock' },
    { inStock: 0, backorder: false, expected: 'out_of_stock' },
    { inStock: 0, backorder: true, expected: 'backorder' },
    { inStock: -3, backorder: true, expected: 'backorder' },
    { inStock: 2, backorder: true, expected: 'low_stock' },
  ])('stock $inStock (backorder: $backorder) → $expected', ({ inStock, backorder, expected }) => {
    expect(
      availabilityOf(aProduct({ inStock, allowSellingWhenOutOfStock: backorder }), 'GBP'),
    ).toBe(expected);
  });

  it('reports not_sold_in_currency before any stock label [R-PRICE-2]', () => {
    expect(availabilityOf(aProduct({ inStock: 50, priceEurMinor: null }), 'EUR')).toBe(
      'not_sold_in_currency',
    );
  });

  it.each([
    { availability: 'available' as const, purchasable: true },
    { availability: 'low_stock' as const, purchasable: true },
    { availability: 'backorder' as const, purchasable: true },
    { availability: 'out_of_stock' as const, purchasable: false },
    { availability: 'not_sold_in_currency' as const, purchasable: false },
  ])('$availability is purchasable: $purchasable', ({ availability, purchasable }) => {
    expect(isPurchasable(availability)).toBe(purchasable);
  });
});

describe('canReserve [R-STOCK-2]', () => {
  it.each([
    { inStock: 3, qty: 3, backorder: false, expected: true },
    { inStock: 3, qty: 4, backorder: false, expected: false },
    { inStock: 0, qty: 5, backorder: true, expected: true },
  ])(
    'stock $inStock, qty $qty, backorder $backorder → $expected',
    ({ inStock, qty, backorder, expected }) => {
      expect(canReserve(aProduct({ inStock, allowSellingWhenOutOfStock: backorder }), qty)).toBe(
        expected,
      );
    },
  );
});

describe('catalogEntry [R-PRICE-2, R-VAT-1, R-STOCK-1]', () => {
  it('prices in the customer currency with the delivery-country VAT', () => {
    const p = aProduct({ priceGbpMinor: 1000, priceEurMinor: 1200 });
    expect(catalogEntry(p, { currency: 'GBP', deliveryCountry: 'GB' })).toMatchObject({
      unitPriceMinor: 1000,
      unitPriceInclVatMinor: 1200,
    });
    // Currency and country are independent: EUR price, GB VAT.
    expect(catalogEntry(p, { currency: 'EUR', deliveryCountry: 'GB' })).toMatchObject({
      unitPriceMinor: 1200,
      unitPriceInclVatMinor: 1440,
    });
    expect(catalogEntry(p, { currency: 'GBP', deliveryCountry: 'IE' })).toMatchObject({
      unitPriceInclVatMinor: 1230,
    });
  });

  it('rounds the VAT half-up on odd cents', () => {
    // 11999 × 23% = 2759.77 → 2760
    const p = aProduct({ priceGbpMinor: 11999 });
    expect(catalogEntry(p, { currency: 'GBP', deliveryCountry: 'IE' }).unitPriceInclVatMinor).toBe(
      14759,
    );
  });

  it('has no price and no stock count when not sold in the currency', () => {
    expect(
      catalogEntry(aProduct({ priceEurMinor: null }), { currency: 'EUR', deliveryCountry: 'IE' }),
    ).toEqual({
      unitPriceMinor: null,
      unitPriceInclVatMinor: null,
      availability: 'not_sold_in_currency',
      remaining: null,
    });
  });

  it.each([
    { inStock: 12, backorder: false, remaining: 12 },
    { inStock: 3, backorder: false, remaining: 3 },
    { inStock: 0, backorder: false, remaining: 0 },
    { inStock: 0, backorder: true, remaining: null },
    { inStock: -2, backorder: true, remaining: null },
  ])('remaining for stock $inStock (backorder $backorder) → $remaining', (c) => {
    const p = aProduct({ inStock: c.inStock, allowSellingWhenOutOfStock: c.backorder });
    expect(catalogEntry(p, { currency: 'GBP', deliveryCountry: 'GB' }).remaining).toBe(c.remaining);
  });
});

describe('stockShortfalls [R-STOCK-2]', () => {
  const a = aProduct({ id: productId('prd_a'), inStock: 3 });
  const b = aProduct({ id: productId('prd_b'), inStock: -2, allowSellingWhenOutOfStock: true });
  const c = aProduct({ id: productId('prd_c'), inStock: 0 });

  it('reports only lines that cannot be reserved, with what is available', () => {
    expect(
      stockShortfalls(
        [a, b, c],
        [
          { productId: a.id, quantity: 3 },
          { productId: b.id, quantity: 20 },
          { productId: c.id, quantity: 1 },
        ],
      ),
    ).toEqual([{ productId: c.id, requested: 1, available: 0 }]);
    expect(stockShortfalls([a], [{ productId: a.id, quantity: 4 }])).toEqual([
      { productId: a.id, requested: 4, available: 3 },
    ]);
  });

  it('ignores unknown products (reported as PRODUCT_NOT_FOUND by pricing)', () => {
    expect(stockShortfalls([], [{ productId: a.id, quantity: 1 }])).toEqual([]);
  });
});

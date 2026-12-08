import { describe, expect, it } from 'vitest';
import { aProduct } from '../test/builders.js';
import { availabilityOf, canReserve, isPurchasable, priceFor } from './catalog.js';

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

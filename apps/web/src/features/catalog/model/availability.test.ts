import { describe, expect, it } from 'vitest';
import { availabilityMeta, maxQuantityFor } from './availability';

describe('availabilityMeta', () => {
  it('labels each availability and blocks only unbuyable ones [R-STOCK-1]', () => {
    expect(availabilityMeta('available', 12, 'GBP')).toMatchObject({
      label: 'In stock',
      purchasable: true,
      reason: null,
    });
    expect(availabilityMeta('low_stock', 2, 'GBP')).toMatchObject({
      label: 'Only 2 left',
      tone: 'warning',
      purchasable: true,
    });
    expect(availabilityMeta('backorder', null, 'GBP')).toMatchObject({
      tone: 'info',
      purchasable: true,
    });
    expect(availabilityMeta('out_of_stock', 0, 'GBP')).toMatchObject({
      purchasable: false,
      reason: 'Out of stock',
    });
    expect(availabilityMeta('not_sold_in_currency', null, 'EUR')).toMatchObject({
      purchasable: false,
      reason: 'Not available in EUR',
    });
  });

  it('caps the line quantity by stock, or by the order limit for backorder', () => {
    expect(maxQuantityFor({ stock: { availability: 'low_stock', remaining: 3 } })).toBe(3);
    expect(maxQuantityFor({ stock: { availability: 'available', remaining: 120 } })).toBe(20);
    expect(maxQuantityFor({ stock: { availability: 'backorder', remaining: null } })).toBe(20);
  });
});

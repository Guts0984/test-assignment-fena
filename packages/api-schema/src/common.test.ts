import { describe, expect, it } from 'vitest';
import { listProductsQuerySchema, productIdSchema } from './catalog.js';
import { hasNoControlChars, paginationQuerySchema } from './common.js';
import { couponCodeSchema } from './coupons.js';
import { quoteRequestSchema } from './orders.js';

describe('client text input rejects control characters (hostile input → 400, not 500)', () => {
  it.each([
    ['product id', () => productIdSchema.safeParse('prd_\u0000mug')],
    ['coupon code', () => couponCodeSchema.safeParse('FURN\u000020')],
    ['search', () => listProductsQuerySchema.safeParse({ search: 'a\u0000b' })],
    ['cursor', () => paginationQuerySchema.safeParse({ cursor: 'abc\u0000' })],
    [
      'quote item',
      () => quoteRequestSchema.safeParse({ items: [{ productId: 'prd_\u0000', quantity: 1 }] }),
    ],
  ])('%s', (_name, parse) => {
    expect(parse().success).toBe(false);
  });

  it('still accepts normal text, including unicode', () => {
    expect(productIdSchema.safeParse('prd_mug').success).toBe(true);
    expect(listProductsQuerySchema.safeParse({ search: 'Café 27"' }).success).toBe(true);
  });

  it.each([
    ['tab', 'a\tb'],
    ['DEL', 'a\u007fb'],
    ['C1', 'a\u0085b'],
  ])('rejects %s', (_n, s) => {
    expect(hasNoControlChars(s)).toBe(false);
  });
});

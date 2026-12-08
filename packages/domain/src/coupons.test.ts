import { describe, expect, it } from 'vitest';
import { aCoupon } from '../test/builders.js';
import { couponStatus, evaluateCoupon, normaliseCouponCode } from './coupons.js';
import { customerId } from './ids.js';
import type { ProductCategory } from './market.js';

const alice = customerId('cus_alice');

describe('couponStatus [R-CPN-7]', () => {
  it.each([
    { expired: false, usedAt: null, expected: 'available' },
    { expired: true, usedAt: null, expected: 'expired' },
    { expired: false, usedAt: new Date('2026-01-01'), expected: 'used' },
    { expired: true, usedAt: new Date('2026-01-01'), expected: 'used' },
  ])('expired=$expired usedAt=$usedAt → $expected', ({ expired, usedAt, expected }) => {
    expect(couponStatus(aCoupon({ expired, usedAt }))).toBe(expected);
  });
});

describe('evaluateCoupon [R-CPN-2]', () => {
  const evaluate = (
    overrides: Parameters<typeof aCoupon>[0] | null,
    lineCategories: readonly ProductCategory[] = ['furniture'],
  ) =>
    evaluateCoupon({
      requestedCode: ' furn20 ',
      coupon: overrides === null ? null : aCoupon(overrides),
      customerId: alice,
      lineCategories,
    });

  it('accepts an owned, unexpired, unused coupon with an applicable line', () => {
    expect(evaluate({ category: 'furniture' }).ok).toBe(true);
  });

  it.each([
    { name: 'unknown code', coupon: null, code: 'COUPON_NOT_FOUND' },
    {
      name: "another customer's coupon",
      coupon: { customerId: customerId('cus_bob') },
      code: 'COUPON_NOT_FOUND',
    },
    { name: 'expired', coupon: { expired: true }, code: 'COUPON_EXPIRED' },
    {
      name: 'already used',
      coupon: { usedAt: new Date('2026-01-01') },
      code: 'COUPON_ALREADY_USED',
    },
    {
      name: 'no matching category',
      coupon: { category: 'electronics' as const },
      code: 'COUPON_NOT_APPLICABLE',
    },
  ])('rejects $name with $code', ({ coupon, code }) => {
    expect(evaluate(coupon)).toEqual({
      ok: false,
      error: { code, details: { couponCode: 'FURN20' } },
    });
  });

  it('applies a null-category coupon to uncategorised lines [R-CPN-3]', () => {
    expect(evaluate({ category: null }, [null]).ok).toBe(true);
  });

  it('normalises codes (trim + upper-case)', () => {
    expect(normaliseCouponCode('  welcome10 ')).toBe('WELCOME10');
  });
});

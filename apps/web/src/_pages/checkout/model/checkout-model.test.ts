import type { CouponView } from '@fena/api-schema';
import { describe, expect, it } from 'vitest';
import { keyForIntent } from '@/shared/lib/idempotency';
import { couponOptions } from './coupon-options';
import { checkoutErrorFor } from './error-copy';

const coupon = (over: Partial<CouponView>): CouponView => ({
  code: 'SAVE10',
  discountPercentage: 10,
  category: null,
  status: 'available',
  ...over,
});

describe('couponOptions', () => {
  it('explains why each coupon cannot be used, in the domain order [R-CPN-2, R-CPN-3]', () => {
    const [used, expired, furniture, global] = couponOptions(
      [
        coupon({ code: 'USED', status: 'used', category: 'electronics' }),
        coupon({ code: 'OLD', status: 'expired' }),
        coupon({ code: 'SOFA20', discountPercentage: 20, category: 'furniture' }),
        coupon({ code: 'ALL5', discountPercentage: 5 }),
      ],
      ['electronics', null],
    );
    expect(used).toMatchObject({ selectable: false, reason: 'Already used' });
    expect(expired).toMatchObject({ selectable: false, reason: 'Expired' });
    expect(furniture).toMatchObject({
      title: '20% off furniture',
      selectable: false,
      reason: 'No furniture items in your cart',
    });
    expect(global).toMatchObject({ title: '5% off everything', selectable: true, reason: null });
  });
});

describe('checkoutErrorFor', () => {
  it('puts each order error next to what the customer can fix', () => {
    expect(checkoutErrorFor('EMAIL_MISMATCH', undefined, 'a@x.com')).toMatchObject({
      field: 'email',
      message: 'Use the email on your account (a@x.com).',
    });
    expect(checkoutErrorFor('CUSTOMER_NOT_FOUND', undefined, 'a@x.com').field).toBe('email');
    expect(checkoutErrorFor('COUPON_ALREADY_USED', undefined, '').field).toBe('coupon');
    expect(
      checkoutErrorFor(
        'INSUFFICIENT_STOCK',
        { items: [{ productId: 'prd_a', requested: 3, available: 1 }] },
        '',
      ),
    ).toMatchObject({ field: 'items', lines: { prd_a: 'Only 1 available' } });
    expect(checkoutErrorFor('INTERNAL_ERROR', undefined, '').field).toBe('form');
  });
});

describe('keyForIntent', () => {
  it('reuses the key for the same payload and rotates it when the payload changes', () => {
    const keys = ['k1', 'k2'];
    const next = () => keys.shift() ?? 'none';
    const first = keyForIntent(null, { a: 1 }, next);
    expect(keyForIntent(first, { a: 1 }, next).key).toBe('k1');
    expect(keyForIntent(first, { a: 2 }, next).key).toBe('k2');
  });
});

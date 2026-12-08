import type { CouponErrorCode } from './errors.js';
import type { CouponId, CustomerId } from './ids.js';
import type { ProductCategory } from './market.js';
import { err, ok, type Result } from './result.js';

export type Coupon = {
  readonly id: CouponId;
  readonly customerId: CustomerId;
  readonly code: string;
  readonly discountPercentage: number;
  /** null → applies to every line [R-CPN-3]. */
  readonly category: ProductCategory;
  readonly expired: boolean;
  readonly usedAt: Date | null;
};

export const COUPON_STATUSES = ['available', 'expired', 'used'] as const;
export type CouponStatus = (typeof COUPON_STATUSES)[number];

/** Status shown in the coupon list [R-CPN-7]. "used" wins over "expired". */
export const couponStatus = (coupon: Coupon): CouponStatus => {
  if (coupon.usedAt !== null) return 'used';
  if (coupon.expired) return 'expired';
  return 'available';
};

export const normaliseCouponCode = (code: string): string => code.trim().toUpperCase();

/** Does the coupon discount a line of this category? [R-CPN-3] */
export const appliesToCategory = (
  coupon: Pick<Coupon, 'category'>,
  category: ProductCategory,
): boolean => coupon.category === null || coupon.category === category;

export type CouponRejection = {
  readonly code: CouponErrorCode;
  readonly details: { readonly couponCode: string };
};

/**
 * Eligibility [R-CPN-2]: owned by the customer, not expired, unused, and at least one
 * applicable line. `coupon` is null when the code isn't among the customer's coupons.
 */
export const evaluateCoupon = (input: {
  readonly requestedCode: string;
  readonly coupon: Coupon | null;
  readonly customerId: CustomerId;
  readonly lineCategories: readonly ProductCategory[];
}): Result<Coupon, CouponRejection> => {
  const { requestedCode, coupon, customerId, lineCategories } = input;
  const reject = (code: CouponErrorCode) =>
    err({ code, details: { couponCode: normaliseCouponCode(requestedCode) } });

  if (coupon === null || coupon.customerId !== customerId) return reject('COUPON_NOT_FOUND');
  if (coupon.usedAt !== null) return reject('COUPON_ALREADY_USED');
  if (coupon.expired) return reject('COUPON_EXPIRED');
  if (!lineCategories.some((category) => appliesToCategory(coupon, category))) {
    return reject('COUPON_NOT_APPLICABLE');
  }
  return ok(coupon);
};

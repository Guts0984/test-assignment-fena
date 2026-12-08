import type { CouponView, Quote } from '@fena/contracts';
import { appliesToCategory, type ProductCategory } from '@fena/domain';
import type { BadgeTone } from '@/shared/components/tone-badge';

export type CouponOption = {
  readonly code: string;
  /** "20% off Furniture" / "10% off everything". */
  readonly title: string;
  readonly status: { readonly label: string; readonly tone: BadgeTone };
  readonly selectable: boolean;
  /** Why it can't be used right now; null when it can. */
  readonly reason: string | null;
};

const CATEGORY_NAME: Readonly<Record<NonNullable<ProductCategory>, string>> = {
  furniture: 'furniture',
  electronics: 'electronics',
};

export const couponTitle = (c: Pick<CouponView, 'discountPercentage' | 'category'>): string =>
  `${String(c.discountPercentage)}% off ${c.category === null ? 'everything' : CATEGORY_NAME[c.category]}`;

/**
 * Picker cards for the customer's coupons against the current basket. Mirrors the
 * domain's eligibility order [R-CPN-2] — used, expired, then category match [R-CPN-3] —
 * so the reason shown is the one the API would give.
 */
export const couponOptions = (
  coupons: readonly CouponView[],
  basketCategories: readonly ProductCategory[],
): readonly CouponOption[] =>
  coupons.map((c) => {
    const base = { code: c.code, title: couponTitle(c) };
    if (c.status === 'used') {
      return {
        ...base,
        status: { label: 'Used', tone: 'muted' },
        selectable: false,
        reason: 'Already used',
      };
    }
    if (c.status === 'expired') {
      return {
        ...base,
        status: { label: 'Expired', tone: 'muted' },
        selectable: false,
        reason: 'Expired',
      };
    }
    if (basketCategories.length > 0 && !basketCategories.some((cat) => appliesToCategory(c, cat))) {
      return {
        ...base,
        status: { label: 'Not applicable', tone: 'warning' },
        selectable: false,
        reason: `No ${c.category === null ? '' : CATEGORY_NAME[c.category]} items in your cart`,
      };
    }
    return {
      ...base,
      status: { label: 'Available', tone: 'success' },
      selectable: true,
      reason: null,
    };
  });

const REJECTION_COPY: Readonly<
  Record<Extract<NonNullable<Quote['coupon']>, { status: 'rejected' }>['reason'], string>
> = {
  COUPON_NOT_FOUND: 'This coupon is not on your account',
  COUPON_EXPIRED: 'This coupon has expired',
  COUPON_ALREADY_USED: 'This coupon has already been used',
  COUPON_NOT_APPLICABLE: 'This coupon doesn’t apply to anything in your cart',
};

/** Server verdict on the selected coupon (the quote is authoritative). */
export const couponRejection = (quote: Quote | undefined): string | null =>
  quote?.coupon?.status === 'rejected' ? REJECTION_COPY[quote.coupon.reason] : null;

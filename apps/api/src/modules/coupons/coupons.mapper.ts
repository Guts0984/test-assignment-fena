import type { CouponView } from '@fena/api-schema';
import { type Coupon, couponId, couponStatus, customerId } from '@fena/domain';
import type { CouponRow } from './coupons.repository.js';

export const toDomainCoupon = (row: CouponRow): Coupon => ({
  id: couponId(row.id),
  customerId: customerId(row.customerId),
  code: row.code,
  discountPercentage: row.discountPercentage,
  category: row.category,
  expired: row.expired,
  usedAt: row.usedAt,
});

export const toCouponView = (row: CouponRow): CouponView => ({
  code: row.code,
  discountPercentage: row.discountPercentage,
  category: row.category,
  status: couponStatus(toDomainCoupon(row)),
});

import { z } from 'zod';
import { productCategorySchema } from './catalog.js';

export const COUPON_STATUSES = ['available', 'expired', 'used'] as const;

export const couponViewSchema = z.object({
  code: z.string(),
  discountPercentage: z.number().int().min(1).max(100),
  category: productCategorySchema,
  status: z.enum(COUPON_STATUSES),
});
export type CouponView = z.infer<typeof couponViewSchema>;

export const couponListResponseSchema = z.object({ items: z.array(couponViewSchema) });
export type CouponListResponse = z.infer<typeof couponListResponseSchema>;

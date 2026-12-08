import { COUPON_STATUSES } from '@fena/domain';
import { z } from 'zod';
import { productCategorySchema } from './catalog.js';
import { inputText } from './common.js';

export const couponCodeSchema = inputText().trim().max(40);

export const couponViewSchema = z.object({
  code: z.string(),
  discountPercentage: z.number().int().min(1).max(100),
  category: productCategorySchema.nullable(),
  status: z.enum(COUPON_STATUSES),
});
export type CouponView = z.infer<typeof couponViewSchema>;

export const couponListResponseSchema = z.object({ items: z.array(couponViewSchema) });
export type CouponListResponse = z.infer<typeof couponListResponseSchema>;

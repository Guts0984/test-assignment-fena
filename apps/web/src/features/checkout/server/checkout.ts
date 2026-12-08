import 'server-only';
import {
  type CouponListResponse,
  couponListResponseSchema,
  type CreateOrderRequest,
  type CustomerView,
  type OrderDetail,
  orderDetailSchema,
} from '@fena/contracts';
import { ok, type Result } from '@fena/domain';
import { getMe } from '@/features/auth/server';
import type { BffContext } from '@/shared/bff/context';
import { callOrdersApi, type UpstreamError } from '@/shared/bff/orders-api';

export const listCoupons = (ctx: BffContext): Promise<Result<CouponListResponse, UpstreamError>> =>
  callOrdersApi(ctx, { method: 'GET', path: '/me/coupons', schema: couponListResponseSchema });

export type CheckoutView = {
  readonly customer: CustomerView;
  readonly coupons: CouponListResponse['items'];
};

/** Everything the checkout screen needs in one BFF call (docs/api.md view models). */
export const checkoutView = async (
  ctx: BffContext,
): Promise<Result<CheckoutView, UpstreamError>> => {
  const [me, coupons] = await Promise.all([getMe(ctx), listCoupons(ctx)]);
  if (!me.ok) return me;
  if (!coupons.ok) return coupons;
  return ok({ customer: me.value.customer, coupons: coupons.value.items });
};

/** Places the order; the idempotency key makes a double submit create one order. */
export const createOrder = (
  ctx: BffContext,
  body: CreateOrderRequest,
  idempotencyKey: string,
): Promise<Result<OrderDetail, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'POST',
    path: '/orders',
    body,
    schema: orderDetailSchema,
    idempotencyKey,
  });

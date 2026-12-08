import 'server-only';
import { type OrderDetail, orderDetailSchema, type PayRequest } from '@fena/contracts';
import type { Result } from '@fena/domain';
import type { BffContext } from '@/shared/bff/context';
import { callOrdersApi, type UpstreamError } from '@/shared/bff/orders-api';

/** Simulated payment: the customer picks the outcome [R-PAY-1]. */
export const payOrder = (
  ctx: BffContext,
  orderId: string,
  body: PayRequest,
  idempotencyKey: string,
): Promise<Result<OrderDetail, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'POST',
    path: `/orders/${encodeURIComponent(orderId)}/payments`,
    body,
    schema: orderDetailSchema,
    idempotencyKey,
  });

/** Full refund; accepted (202) and completed by the worker [R-REF-1]. */
export const requestRefund = (
  ctx: BffContext,
  orderId: string,
  idempotencyKey: string,
): Promise<Result<OrderDetail, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'POST',
    path: `/orders/${encodeURIComponent(orderId)}/refund`,
    body: {},
    schema: orderDetailSchema,
    idempotencyKey,
  });

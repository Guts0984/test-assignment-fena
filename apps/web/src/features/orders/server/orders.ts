import 'server-only';
import {
  type ListOrdersQuery,
  type OrderDetail,
  orderDetailSchema,
  type OrderListResponse,
  orderListResponseSchema,
} from '@fena/contracts';
import type { Result } from '@fena/domain';
import type { BffContext } from '@/shared/bff/context';
import { callOrdersApi, type UpstreamError } from '@/shared/bff/orders-api';

export const listOrders = (
  ctx: BffContext,
  query: ListOrdersQuery,
): Promise<Result<OrderListResponse, UpstreamError>> => {
  const params = new URLSearchParams({ limit: String(query.limit) });
  if (query.cursor !== undefined) params.set('cursor', query.cursor);
  if (query.status !== undefined) params.set('status', query.status);
  return callOrdersApi(ctx, {
    method: 'GET',
    path: `/orders?${params.toString()}`,
    schema: orderListResponseSchema,
  });
};

/** Order detail view model (status, actions, attempts, email, timeline). */
export const getOrder = (
  ctx: BffContext,
  id: string,
): Promise<Result<OrderDetail, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'GET',
    path: `/orders/${encodeURIComponent(id)}`,
    schema: orderDetailSchema,
  });

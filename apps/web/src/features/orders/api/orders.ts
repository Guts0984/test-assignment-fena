'use client';

import {
  type OrderDetail,
  orderDetailSchema,
  type OrderListFilter,
  type OrderListResponse,
  orderListResponseSchema,
} from '@fena/contracts';
import { type InfiniteData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/shared/api/client';
import { ORDERS_PAGE_SIZE } from '../model/filters';

export const ordersKey = (status: OrderListFilter | null) => ['orders', status ?? 'all'] as const;
export const orderKey = (id: string) => ['order', id] as const;

/** Data + the moment it arrived (for server-clock-corrected countdowns). */
export type Received<T> = { readonly data: T; readonly receivedAt: number };

const fetchOrders = async (
  status: OrderListFilter | null,
  cursor: string | null,
): Promise<Received<OrderListResponse>> => {
  const params = new URLSearchParams({ limit: String(ORDERS_PAGE_SIZE) });
  if (status !== null) params.set('status', status);
  if (cursor !== null) params.set('cursor', cursor);
  const data = await apiFetch(`/api/orders?${params.toString()}`, {
    schema: orderListResponseSchema,
  });
  return { data, receivedAt: Date.now() };
};

export const useOrders = (
  status: OrderListFilter | null,
  initial: { readonly status: OrderListFilter | null; readonly page: OrderListResponse },
) =>
  useInfiniteQuery({
    queryKey: ordersKey(status),
    queryFn: ({ pageParam }) => fetchOrders(status, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.data.nextCursor,
    ...(status === initial.status
      ? {
          initialData: (): InfiniteData<Received<OrderListResponse>, string | null> => ({
            pages: [{ data: initial.page, receivedAt: Date.now() }],
            pageParams: [null],
          }),
        }
      : {}),
  });

export const fetchOrder = async (id: string): Promise<Received<OrderDetail>> => ({
  data: await apiFetch(`/api/views/order/${encodeURIComponent(id)}`, {
    schema: orderDetailSchema,
  }),
  receivedAt: Date.now(),
});

/** Order detail; server-rendered first, then kept fresh by SSE invalidations. */
export const useOrder = (initial: OrderDetail) =>
  useQuery({
    queryKey: orderKey(initial.id),
    queryFn: () => fetchOrder(initial.id),
    initialData: () => ({ data: initial, receivedAt: Date.now() }),
    staleTime: 5_000,
  });

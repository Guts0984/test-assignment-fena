import 'server-only';
import {
  type ListProductsQuery,
  type ProductListResponse,
  productListResponseSchema,
  type ProductView,
  productViewSchema,
} from '@fena/contracts';
import type { Result } from '@fena/domain';
import type { BffContext } from '@/shared/bff/context';
import { callOrdersApi, type UpstreamError } from '@/shared/bff/orders-api';

const toSearch = (query: ListProductsQuery): string => {
  const params = new URLSearchParams({ limit: String(query.limit) });
  if (query.cursor !== undefined) params.set('cursor', query.cursor);
  if (query.search !== undefined && query.search !== '') params.set('search', query.search);
  if (query.category !== undefined) params.set('category', query.category);
  return params.toString();
};

export const listProducts = (
  ctx: BffContext,
  query: ListProductsQuery,
): Promise<Result<ProductListResponse, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'GET',
    path: `/products?${toSearch(query)}`,
    schema: productListResponseSchema,
  });

export const getProduct = (
  ctx: BffContext,
  id: string,
): Promise<Result<ProductView, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'GET',
    path: `/products/${encodeURIComponent(id)}`,
    schema: productViewSchema,
  });

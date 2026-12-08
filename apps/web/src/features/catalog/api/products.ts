'use client';

import { type ProductListResponse, productListResponseSchema } from '@fena/contracts';
import { type InfiniteData, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { apiFetch } from '@/shared/api/client';
import { type CategoryFilter, PAGE_SIZE } from '../model/filters';

export type ProductFilters = {
  readonly search: string | undefined;
  readonly category: CategoryFilter | undefined;
};

export const productsKey = (f: ProductFilters) =>
  ['products', { search: f.search ?? '', category: f.category ?? 'all' }] as const;

const fetchProducts = (f: ProductFilters, cursor: string | null): Promise<ProductListResponse> => {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (cursor !== null) params.set('cursor', cursor);
  if (f.search !== undefined) params.set('search', f.search);
  if (f.category !== undefined) params.set('category', f.category);
  return apiFetch(`/api/products?${params.toString()}`, { schema: productListResponseSchema });
};

/** Paged catalogue; the first page for the initial URL arrives from the server render. */
export const useProducts = (
  filters: ProductFilters,
  initial: { readonly filters: ProductFilters; readonly page: ProductListResponse },
) => {
  const isInitial =
    filters.search === initial.filters.search && filters.category === initial.filters.category;
  return useInfiniteQuery({
    queryKey: productsKey(filters),
    queryFn: ({ pageParam }) => fetchProducts(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
    ...(isInitial
      ? {
          initialData: {
            pages: [initial.page],
            pageParams: [null],
          } satisfies InfiniteData<ProductListResponse, string | null>,
        }
      : {}),
  });
};

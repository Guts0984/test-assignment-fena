'use client';

import type { ProductListResponse } from '@fena/api-schema';
import { SearchX } from 'lucide-react';
import { useQueryStates } from 'nuqs';
import { useDebouncedValue } from '@/shared/lib/use-debounced-value';
import { Button } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tabs, TabsContent } from '@/shared/ui/tabs';
import { type ProductFilters as Filters, useProducts } from '../api/products';
import { CATEGORY_TABS, catalogFilterParsers, normaliseSearch } from '../model/filters';
import { ProductTile } from './product-tile';
import { ProductFilters } from './product-filters';

export const ProductGridSkeleton = ({ count = 8 }: { readonly count?: number }) => (
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="bg-card overflow-hidden rounded-2xl border">
        <Skeleton className="aspect-[4/3] rounded-none" />
        <div className="grid gap-3 p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    ))}
  </div>
);

/** Filters (URL state) + grid + "Load more". */
export const CatalogView = ({
  initial,
}: {
  readonly initial: { readonly filters: Filters; readonly page: ProductListResponse };
}) => {
  const [{ q, category }, setFilters] = useQueryStates(catalogFilterParsers, {
    history: 'replace',
  });
  const search = normaliseSearch(useDebouncedValue(q, 300));
  const query = useProducts({ search, category: category ?? undefined }, initial);
  const products = query.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = search !== undefined || category !== null;

  const clear = () => {
    void setFilters({ q: null, category: null });
  };

  return (
    <Tabs
      value={category ?? 'all'}
      onValueChange={(v) => {
        const tab = CATEGORY_TABS.find((t) => t.value === v);
        void setFilters({ category: tab === undefined || tab.value === 'all' ? null : tab.value });
      }}
      className="grid gap-6"
    >
      <ProductFilters
        search={q}
        onSearch={(value) => {
          void setFilters({ q: value === '' ? null : value });
        }}
      />
      {/* One panel for the active tab: the tab's aria-controls points at real content. */}
      <TabsContent value={category ?? 'all'} className="grid gap-6">
        <div
          className="text-muted-foreground flex items-center justify-between text-sm"
          aria-live="polite"
        >
          <span>
            {query.isPending
              ? 'Loading…'
              : `${String(products.length)}${query.hasNextPage ? '+' : ''} ${products.length === 1 ? 'product' : 'products'}`}
          </span>
          {filtered && (
            <Button variant="link" size="sm" className="h-auto p-0" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        {query.isPending ? (
          <ProductGridSkeleton />
        ) : query.isError ? (
          <Empty role="alert">
            <EmptyHeader>
              <EmptyTitle>We couldn’t load the products.</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" onClick={() => void query.refetch()}>
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : products.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchX aria-hidden />
              </EmptyMedia>
              <EmptyTitle>
                {search === undefined
                  ? 'No products in this category'
                  : `No products match “${search}”`}
              </EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" onClick={clear}>
                Clear filters
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div
            className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${query.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            {products.map((p) => (
              <ProductTile key={p.id} product={p} />
            ))}
          </div>
        )}

        {query.hasNextPage && (
          <div className="flex justify-center">
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
};

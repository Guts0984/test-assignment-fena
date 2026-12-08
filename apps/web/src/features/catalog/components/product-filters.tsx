'use client';

import { Search, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { CATEGORY_TABS, type CategoryFilter } from '../model/filters';

export const ProductFilters = ({
  search,
  category,
  onSearch,
  onCategory,
}: {
  readonly search: string;
  readonly category: CategoryFilter | null;
  readonly onSearch: (q: string) => void;
  readonly onCategory: (c: CategoryFilter | null) => void;
}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <Tabs
      value={category ?? 'all'}
      onValueChange={(v) => {
        const tab = CATEGORY_TABS.find((t) => t.value === v);
        onCategory(tab === undefined || tab.value === 'all' ? null : tab.value);
      }}
    >
      <TabsList className="w-full sm:w-auto">
        {CATEGORY_TABS.map((t) => (
          <TabsTrigger key={t.value} value={t.value} className="flex-1 sm:flex-none">
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
    <div className="relative sm:w-72">
      <Search
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        aria-hidden
      />
      <Input
        type="search"
        aria-label="Search products"
        placeholder="Search products"
        value={search}
        maxLength={100}
        onChange={(e) => {
          onSearch(e.target.value);
        }}
        className="h-10 pr-9 pl-9"
      />
      {search !== '' && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-1 size-8 -translate-y-1/2"
          aria-label="Clear search"
          onClick={() => {
            onSearch('');
          }}
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  </div>
);

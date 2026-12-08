'use client';

import { Search, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { CATEGORY_TABS } from '../model/filters';

/** Category tab list (inside the catalogue's <Tabs>) + search box. */
export const ProductFilters = ({
  search,
  onSearch,
}: {
  readonly search: string;
  readonly onSearch: (q: string) => void;
}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <TabsList className="w-full sm:w-auto">
      {CATEGORY_TABS.map((t) => (
        <TabsTrigger key={t.value} value={t.value} className="flex-1 sm:flex-none">
          {t.label}
        </TabsTrigger>
      ))}
    </TabsList>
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

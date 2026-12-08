import { CATEGORY_FILTERS } from '@fena/api-schema';
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

/** Catalogue filters live in the URL (`?q=lamp&category=furniture`), shared by RSC and client. */
export const catalogFilterParsers = {
  q: parseAsString.withDefault(''),
  category: parseAsStringLiteral(CATEGORY_FILTERS),
};

export type CategoryFilter = (typeof CATEGORY_FILTERS)[number];

export const CATEGORY_TABS: readonly {
  readonly value: CategoryFilter | 'all';
  readonly label: string;
}[] = [
  { value: 'all', label: 'All' },
  { value: 'furniture', label: 'Furniture' },
  { value: 'electronics', label: 'Electronics' },
  { value: 'none', label: 'Other' },
];

export const PAGE_SIZE = 24;

/** Search text sent upstream: trimmed, empty → none. */
export const normaliseSearch = (q: string): string | undefined => {
  const trimmed = q.trim().slice(0, 100);
  return trimmed === '' ? undefined : trimmed;
};

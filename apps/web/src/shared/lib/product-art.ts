import type { ProductCategory } from '@fena/domain';

export type ArtKind = 'furniture' | 'electronics' | 'other';

export const artKindOf = (category: ProductCategory): ArtKind => category ?? 'other';

/** Stable small hash so a product always gets the same icon variant. */
export const artVariant = (productId: string, variants: number): number =>
  Array.from({ length: productId.length }, (_, i) => productId.charCodeAt(i)).reduce(
    (h, code) => (h * 31 + code) >>> 0,
    7,
  ) % variants;

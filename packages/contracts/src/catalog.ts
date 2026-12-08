import { AVAILABILITIES, CURRENCIES, PRODUCT_CATEGORIES } from '@fena/domain';
import { z } from 'zod';
import { pageSchema, paginationQuerySchema } from './pagination.js';
import { inputText } from './text.js';

export const productCategorySchema = z.enum(PRODUCT_CATEGORIES).nullable();

/** `category=none` selects uncategorised products. */
export const CATEGORY_FILTERS = [...PRODUCT_CATEGORIES, 'none'] as const;

export const listProductsQuerySchema = paginationQuerySchema.extend({
  search: inputText().trim().max(100).optional(),
  category: z.enum(CATEGORY_FILTERS).optional(),
});
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

/** Product ids are existing data (`prd_*`); anything else is simply not found. */
export const productIdSchema = inputText().min(1).max(100);

export const productViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  category: productCategorySchema,
  currency: z.enum(CURRENCIES),
  unitPriceMinor: z.number().int().nonnegative().nullable(),
  unitPriceInclVatMinor: z.number().int().nonnegative().nullable(),
  stock: z.object({
    availability: z.enum(AVAILABILITIES),
    remaining: z.number().int().nonnegative().nullable(),
  }),
});
export type ProductView = z.infer<typeof productViewSchema>;

export const productListResponseSchema = pageSchema(productViewSchema);
export type ProductListResponse = z.infer<typeof productListResponseSchema>;

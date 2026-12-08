import { z } from 'zod';
import { inputText } from './text.js';

/** `?cursor=<opaque>&limit=20` → `{ items, nextCursor }` (docs/api.md). */
export const paginationQuerySchema = z.object({
  cursor: inputText().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

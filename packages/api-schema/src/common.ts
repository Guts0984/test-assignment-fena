// Building blocks shared by the resource schemas.
import { z } from 'zod';

/** True when the text has no control characters (C0 incl. NUL/CR/LF/ESC, DEL, C1). */
export const hasNoControlChars = (s: string): boolean => !/\p{Cc}/u.test(s);

/**
 * Free-text input from clients (ids, codes, search, cursors). Control characters are
 * never legitimate here, and Postgres rejects NUL outright (SQLSTATE 22021) — reject
 * them at the boundary as a 400 instead of letting them reach SQL.
 */
export const inputText = () =>
  z.string().refine(hasNoControlChars, { error: 'Must not contain control characters' });

/** Money in integer minor units (pence / cents). */
export const minorUnits = z.number().int().nonnegative();

export const isoDateTime = z.iso.datetime({ offset: true });

/** `?cursor=<opaque>&limit=20` → `{ items, nextCursor }` (docs/api.md). */
export const paginationQuerySchema = z.object({
  cursor: inputText().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

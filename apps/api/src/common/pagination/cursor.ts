import type { z } from 'zod';
import { DomainException } from '../exceptions/domain.exception.js';

/** Opaque keyset cursor: base64url(JSON). Clients never parse it. */
export const encodeCursor = (position: unknown): string =>
  Buffer.from(JSON.stringify(position), 'utf8').toString('base64url');

/** A tampered or stale-format cursor is a client error, never a 500. */
export const decodeCursor = <T>(cursor: string, schema: z.ZodType<T>): T => {
  const invalid = () =>
    new DomainException('VALIDATION_FAILED', {
      issues: [{ path: 'cursor', message: 'Invalid cursor' }],
    });
  try {
    const parsed = schema.safeParse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
    if (!parsed.success) throw invalid();
    return parsed.data;
  } catch (error) {
    if (error instanceof DomainException) throw error;
    throw invalid();
  }
};

/** Fetch `limit + 1` rows; the extra row only says whether there is a next page. */
export const paginate = <Row>(
  rows: readonly Row[],
  limit: number,
  positionOf: (row: Row) => unknown,
): { items: Row[]; nextCursor: string | null } => {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > limit && last !== undefined ? encodeCursor(positionOf(last)) : null,
  };
};

/** Escape LIKE wildcards so user input matches literally. */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

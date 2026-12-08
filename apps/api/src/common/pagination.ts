import type { z } from 'zod';
import { ApiException } from './errors/api.exception.js';

/** Opaque keyset cursor: base64url(JSON). Clients never parse it. */
const encodeCursor = (position: unknown): string =>
  Buffer.from(JSON.stringify(position), 'utf8').toString('base64url');

const parseJson = (cursor: string): unknown => {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
};

/** A tampered or stale-format cursor is a client error, never a 500. */
export const decodeCursor = <T>(cursor: string, schema: z.ZodType<T>): T => {
  const parsed = schema.safeParse(parseJson(cursor));
  if (!parsed.success) {
    throw new ApiException('VALIDATION_FAILED', {
      issues: [{ path: 'cursor', message: 'Invalid cursor' }],
    });
  }
  return parsed.data;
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

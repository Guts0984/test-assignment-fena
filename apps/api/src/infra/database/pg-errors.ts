type PgLikeError = {
  readonly code?: unknown;
  readonly constraint?: unknown;
  readonly cause?: unknown;
};

const pgErrorOf = (error: unknown): PgLikeError | null => {
  // drizzle wraps driver errors in DrizzleQueryError { cause }.
  for (let current = error, depth = 0; depth < 3; depth += 1) {
    if (typeof current !== 'object' || current === null) return null;
    const candidate = current as PgLikeError;
    if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code))
      return candidate;
    current = candidate.cause;
  }
  return null;
};

/** True for a unique_violation (23505) on the given constraint. */
export const isUniqueViolation = (error: unknown, constraint: string): boolean => {
  const pg = pgErrorOf(error);
  return pg !== null && pg.code === '23505' && pg.constraint === constraint;
};

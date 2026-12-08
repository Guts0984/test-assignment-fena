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

/**
 * Postgres rejected a *value* the client sent (NUL byte 22021, malformed text 22P02,
 * untranslatable character 22P05): a 400, not a server fault. Schemas reject these
 * first; this is the safety net.
 */
export const isInvalidInputError = (error: unknown): boolean => {
  const code = pgErrorOf(error)?.code;
  return code === '22021' || code === '22P02' || code === '22P05';
};

/** Loggable summary of a driver error: SQLSTATE + message, never the SQL or its params. */
export const pgErrorSummary = (
  error: unknown,
): { readonly pgCode: string; readonly pgMessage: string } | null => {
  const pg = pgErrorOf(error);
  if (pg === null || typeof pg.code !== 'string') return null;
  const message = (pg as { message?: unknown }).message;
  return { pgCode: pg.code, pgMessage: typeof message === 'string' ? message : '' };
};

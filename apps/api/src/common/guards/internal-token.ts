import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** Constant-time check of the BFF's X-Internal-Token (hashing equalises lengths). */
export const createInternalTokenVerifier = (expected: string) => {
  const expectedDigest = digest(expected);
  return (header: string | readonly string[] | undefined): boolean =>
    typeof header === 'string' && timingSafeEqual(digest(header), expectedDigest);
};

/** Paths callable without the token: container healthchecks only. */
export const TOKEN_EXEMPT_PATHS: ReadonlySet<string> = new Set(['/v1/health']);

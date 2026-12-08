import { hasNoControlChars } from '@fena/api-schema';

const PROBE_ORIGIN = 'http://fena.invalid';
// Browsers read "\" as "/" and drop tabs/newlines, so "/\evil.example" or
// "/\t/evil.example" would become a protocol-relative URL to another site.
const isUnsafePath = (path: string): boolean => path.includes('\\') || !hasNoControlChars(path);

/**
 * Only same-site paths are valid `next` targets (no open redirect): the value must be
 * a path, contain no backslash or control character, and still resolve to our own
 * origin when parsed like a browser would.
 */
export const safeNextPath = (next: string | null | undefined): string => {
  if (next === null || next === undefined || !next.startsWith('/') || isUnsafePath(next)) {
    return '/';
  }
  try {
    const url = new URL(next, PROBE_ORIGIN);
    return url.origin === PROBE_ORIGIN ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
};

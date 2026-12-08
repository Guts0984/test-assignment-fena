import { hasNoControlChars } from '@fena/contracts';
/** Paths reachable without a session cookie. */
const PUBLIC_PATHS = new Set(['/login', '/api/auth/login', '/api/health']);

export type RouteDecision =
  | { readonly kind: 'next' }
  | { readonly kind: 'redirect'; readonly to: string }
  | { readonly kind: 'unauthorized' };

/**
 * `proxy.ts` decision (pure, unit-tested). The cookie's presence is only a hint for
 * navigation; the Orders API validates the session on every call.
 */
export const decideRoute = (input: {
  readonly pathname: string;
  readonly search: string;
  readonly hasSession: boolean;
}): RouteDecision => {
  const { pathname, search, hasSession } = input;
  if (pathname === '/login') return hasSession ? { kind: 'redirect', to: '/' } : { kind: 'next' };
  if (hasSession || PUBLIC_PATHS.has(pathname)) return { kind: 'next' };
  if (pathname.startsWith('/api/')) return { kind: 'unauthorized' };
  const next = `${pathname}${search}`;
  return {
    kind: 'redirect',
    to: next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`,
  };
};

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

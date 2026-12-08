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

/** Only same-site relative paths are valid `next` targets (no open redirect). */
export const safeNextPath = (next: string | null | undefined): string =>
  next !== null && next !== undefined && next.startsWith('/') && !next.startsWith('//')
    ? next
    : '/';

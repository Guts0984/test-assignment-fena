/** Paths reachable without a session cookie. */
const PUBLIC_PATHS = new Set(['/login', '/api/auth/login', '/api/health']);
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export type RouteDecision =
  | { readonly kind: 'next' }
  | { readonly kind: 'redirect'; readonly to: string }
  | { readonly kind: 'unauthorized' }
  | { readonly kind: 'csrf-rejected' };

/**
 * Where a request may go (pure, unit-tested). The cookie's presence is only a hint for
 * navigation; the Orders API validates the session on every call.
 */
export const decideRoute = (input: {
  readonly method: string;
  readonly pathname: string;
  readonly search: string;
  readonly hasSession: boolean;
  /** The browser said the request came from this site (Origin or Sec-Fetch-Site). */
  readonly sameOrigin: boolean;
}): RouteDecision => {
  const { method, pathname, search, hasSession, sameOrigin } = input;
  const isApi = pathname.startsWith('/api/');
  // CSRF: a BFF mutation must come from our own pages. The SameSite=Lax cookie is the second layer.
  if (isApi && !SAFE_METHODS.has(method) && !sameOrigin) return { kind: 'csrf-rejected' };
  if (pathname === '/login') return hasSession ? { kind: 'redirect', to: '/' } : { kind: 'next' };
  if (hasSession || PUBLIC_PATHS.has(pathname)) return { kind: 'next' };
  if (isApi) return { kind: 'unauthorized' };
  const next = `${pathname}${search}`;
  return {
    kind: 'redirect',
    to: next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`,
  };
};

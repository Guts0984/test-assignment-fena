import { type NextRequest, NextResponse } from 'next/server';
import { errorResponse, requestIdFrom, SESSION_COOKIE } from '@/shared/api/index.server';
import { serverEnv } from '@/shared/config';
import { decideRoute } from './decide-route';

const isSameOrigin = (req: NextRequest): boolean => {
  const origin = req.headers.get('origin');
  if (origin !== null) return origin === serverEnv().APP_ORIGIN;
  return req.headers.get('sec-fetch-site') === 'same-origin';
};

/**
 * Next 16 request proxy (formerly middleware): CSRF check for BFF mutations and auth
 * redirects. The cookie is just a hint for navigation; the Orders API validates the
 * session on every call.
 */
export const proxy = (req: NextRequest): NextResponse => {
  const decision = decideRoute({
    method: req.method,
    pathname: req.nextUrl.pathname,
    search: req.nextUrl.search,
    hasSession: (req.cookies.get(SESSION_COOKIE)?.value ?? '') !== '',
    sameOrigin: isSameOrigin(req),
  });
  switch (decision.kind) {
    case 'next':
      return NextResponse.next();
    case 'redirect':
      return NextResponse.redirect(new URL(decision.to, req.url));
    case 'unauthorized':
      return errorResponse(401, 'UNAUTHENTICATED', 'Please sign in', requestIdFrom(req.headers));
    case 'csrf-rejected':
      return errorResponse(
        403,
        'CSRF_REJECTED',
        'Request blocked: it did not come from this site',
        requestIdFrom(req.headers),
      );
  }
};

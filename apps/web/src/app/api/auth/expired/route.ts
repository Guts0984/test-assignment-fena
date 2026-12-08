import { NextResponse } from 'next/server';
import { getMe } from '@/features/auth/server';
import { clearSessionCookie, contextFrom, handle } from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

/**
 * The API no longer knows our session: drop the cookie and go to the login page.
 * Reachable by GET (server components redirect here), so it first asks the API: a
 * still-valid session is left alone — a cross-site link can't log anyone out (audit L8).
 */
export const GET = handle(async (req) => {
  const me = await getMe(contextFrom(req));
  // Only a definite 401 ends the session; an API outage must not log people out.
  if (me.ok || me.error.status !== 401) return NextResponse.redirect(new URL('/', req.url));
  return clearSessionCookie(NextResponse.redirect(new URL('/login', req.url)));
});

import { NextResponse } from 'next/server';
import { clearSessionCookie, getMe, handle } from '@/shared/api/index.server';

/**
 * The API no longer knows our session: drop the cookie and go to the login page.
 * Reachable by GET (server components redirect here), so it first asks the API: a
 * still-valid session is left alone, so a cross-site link can't log anyone out.
 */
export const GET = handle(async (req, ctx) => {
  const me = await getMe(ctx);
  // Only a definite 401 ends the session; an API outage must not log people out.
  if (me.ok || me.error.status !== 401) return NextResponse.redirect(new URL('/', req.url));
  return clearSessionCookie(NextResponse.redirect(new URL('/login', req.url)));
});

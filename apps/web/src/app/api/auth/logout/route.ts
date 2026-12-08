import { NextResponse } from 'next/server';
import { logout } from '@/features/auth/server';
import {
  clearSessionCookie,
  contextFrom,
  csrfRejected,
  handle,
  isSameOrigin,
} from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

/** Always clears the cookie, even if the API session is already gone. */
export const POST = handle(async (req) => {
  const ctx = contextFrom(req);
  if (!isSameOrigin(req)) return csrfRejected(ctx);
  if (ctx.sessionToken !== null) await logout(ctx);
  return clearSessionCookie(new NextResponse(null, { status: 204 }));
});

import { NextResponse } from 'next/server';
import { clearSessionCookie, handle, logout } from '@/shared/api/index.server';

/** Always clears the cookie, even if the API session is already gone. */
export const POST = handle(async (_req, ctx) => {
  if (ctx.sessionToken !== null) await logout(ctx);
  return clearSessionCookie(new NextResponse(null, { status: 204 }));
});

import { NextResponse } from 'next/server';
import { clearSessionCookie, handle } from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

/** The API no longer knows our session: drop the cookie and go to the login page. */
export const GET = handle((req) =>
  Promise.resolve(clearSessionCookie(NextResponse.redirect(new URL('/login', req.url)))),
);

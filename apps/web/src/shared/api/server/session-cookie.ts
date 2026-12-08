import 'server-only';
import type { NextResponse } from 'next/server';
import { serverEnv } from '@/shared/config';

/** httpOnly cookie holding the Orders API session token; browser JS never sees it. */
export const SESSION_COOKIE = 'fena_sid';

export const setSessionCookie = (
  res: NextResponse,
  token: string,
  expiresAt: string,
): NextResponse => {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: serverEnv().COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    expires: new Date(expiresAt),
  });
  return res;
};

export const clearSessionCookie = (res: NextResponse): NextResponse => {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0, sameSite: 'lax' });
  return res;
};

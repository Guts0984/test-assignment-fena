import { loginRequestSchema } from '@fena/contracts';
import { NextResponse } from 'next/server';
import { login } from '@/features/auth/server';
import {
  contextFrom,
  csrfRejected,
  handle,
  isSameOrigin,
  readJson,
  setSessionCookie,
  upstreamErrorResponse,
  validationFailed,
} from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

/** Signs in; the session token goes into an httpOnly cookie and never into the body. */
export const POST = handle(async (req) => {
  const ctx = contextFrom(req);
  if (!isSameOrigin(req)) return csrfRejected(ctx);
  const body = await readJson(req, loginRequestSchema);
  if (body === null) return validationFailed(ctx);
  const result = await login({ ...ctx, sessionToken: null }, body);
  if (!result.ok) return upstreamErrorResponse(result.error);
  const res = NextResponse.json(
    { customer: result.value.customer },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
  return setSessionCookie(res, result.value.sessionToken, result.value.expiresAt);
});

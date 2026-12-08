import 'server-only';
import { type ErrorBody, type ErrorCode, idempotencyKeySchema } from '@fena/contracts';
import type { Result } from '@fena/domain';
import { type NextRequest, NextResponse } from 'next/server';
import { serverEnv } from '../config/env';
import { type BffContext, buildContext, SESSION_COOKIE } from './context';
import type { UpstreamError } from './orders-api';

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export const contextFrom = (req: NextRequest): BffContext =>
  buildContext(req.headers, req.cookies.get(SESSION_COOKIE)?.value ?? null);

export const errorResponse = (
  status: number,
  code: ErrorCode,
  message: string,
  requestId: string,
  extra: { readonly details?: unknown; readonly retryAfter?: string | null } = {},
): NextResponse => {
  const body: ErrorBody = {
    error: { code, message, ...(extra.details === undefined ? {} : { details: extra.details }) },
    requestId,
  };
  const res = NextResponse.json(body, { status, headers: NO_STORE });
  if (extra.retryAfter !== undefined && extra.retryAfter !== null) {
    res.headers.set('Retry-After', extra.retryAfter);
  }
  return res;
};

export const clearSessionCookie = (res: NextResponse): NextResponse => {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0, sameSite: 'lax' });
  return res;
};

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

/** Upstream error → same `{ error, requestId }` body; a 401 also drops our cookie. */
export const upstreamErrorResponse = (e: UpstreamError): NextResponse => {
  const res = errorResponse(
    e.status,
    e.body.error.code,
    e.body.error.message,
    e.body.requestId ?? 'unknown',
    {
      details: e.body.error.details,
      retryAfter: e.retryAfter,
    },
  );
  return e.status === 401 ? clearSessionCookie(res) : res;
};

/** `ok` → JSON (no-store), `err` → mapped error. */
export const respond = <T>(result: Result<T, UpstreamError>, status = 200): NextResponse =>
  result.ok
    ? NextResponse.json(result.value, { status, headers: NO_STORE })
    : upstreamErrorResponse(result.error);

/**
 * CSRF for mutations: the browser must say the request is same-origin (Origin
 * header or Sec-Fetch-Site) and send JSON. SameSite=Lax cookie is the second layer.
 */
export const isSameOrigin = (req: NextRequest): boolean => {
  const origin = req.headers.get('origin');
  if (origin !== null) return origin === serverEnv().APP_ORIGIN;
  return req.headers.get('sec-fetch-site') === 'same-origin';
};

export const csrfRejected = (ctx: BffContext): NextResponse =>
  errorResponse(
    403,
    'CSRF_REJECTED',
    'Request blocked: it did not come from this site',
    ctx.requestId,
  );

/** Wraps a route handler: anything unexpected becomes a generic 500 (never a stack trace). */
export const handle =
  <A extends unknown[]>(fn: (req: NextRequest, ...rest: A) => Promise<NextResponse | Response>) =>
  async (req: NextRequest, ...rest: A): Promise<NextResponse | Response> => {
    try {
      return await fn(req, ...rest);
    } catch {
      return errorResponse(
        500,
        'INTERNAL_ERROR',
        'Something went wrong',
        contextFrom(req).requestId,
      );
    }
  };

/** Parses a JSON body with a zod schema; null when it is not valid. */
export const readJson = async <T>(
  req: NextRequest,
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
): Promise<T | null> => {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) return null;
  const json: unknown = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  return parsed.success ? parsed.data : null;
};

export const validationFailed = (ctx: BffContext): NextResponse =>
  errorResponse(400, 'VALIDATION_FAILED', 'Please check the highlighted fields', ctx.requestId);

/** Mutations carry one UUID Idempotency-Key per user intent; the BFF forwards it. */
export const idempotencyKeyOr400 = (
  req: NextRequest,
  ctx: BffContext,
): { readonly key: string } | { readonly response: NextResponse } => {
  const key = idempotencyKeySchema.safeParse(req.headers.get('idempotency-key'));
  return key.success
    ? { key: key.data }
    : {
        response: errorResponse(
          400,
          'IDEMPOTENCY_KEY_REQUIRED',
          'Idempotency-Key header (UUID) is required',
          ctx.requestId,
        ),
      };
};

/** Order ids are UUIDs; anything else is simply not found (no existence leak). */
export const orderNotFound = (ctx: BffContext): NextResponse =>
  errorResponse(404, 'ORDER_NOT_FOUND', 'Order not found', ctx.requestId);

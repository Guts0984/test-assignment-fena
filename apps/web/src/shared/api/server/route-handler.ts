import 'server-only';
import {
  type ErrorBody,
  type ErrorCode,
  idempotencyKeySchema,
  orderIdSchema,
  productIdSchema,
} from '@fena/api-schema';
import type { Result } from '@fena/domain';
import { type NextRequest, NextResponse } from 'next/server';
import type { z } from 'zod';
import { type BffContext, buildContext } from './context';
import type { UpstreamError } from './orders-api';
import { clearSessionCookie, SESSION_COOKIE } from './session-cookie';

// Helpers for the BFF route handlers (`_app/api-routes`).

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

/** The `{ error, requestId }` body every BFF error uses. */
export const errorResponse = (
  status: number,
  code: ErrorCode,
  message: string,
  requestId: string,
): NextResponse =>
  NextResponse.json({ error: { code, message }, requestId } satisfies ErrorBody, {
    status,
    headers: NO_STORE,
  });

/** An Orders API error goes to the browser as is; a 401 also drops our cookie. */
const upstreamErrorResponse = (e: UpstreamError): NextResponse => {
  const res = NextResponse.json(e.body, { status: e.status, headers: NO_STORE });
  if (e.retryAfter !== null) res.headers.set('Retry-After', e.retryAfter);
  return e.status === 401 ? clearSessionCookie(res) : res;
};

/** Orders API result → JSON response (`ok`) or its error (`err`). */
export const respond = <T>(result: Result<T, UpstreamError>, status = 200): NextResponse =>
  result.ok
    ? NextResponse.json(result.value, { status, headers: NO_STORE })
    : upstreamErrorResponse(result.error);

/**
 * Wraps a route handler and gives it the request's BffContext. The helpers below end a
 * request by throwing its error response, which is returned as is; anything else thrown
 * is a bug and becomes a generic 500 (never a stack trace).
 */
export const handle =
  <A extends unknown[]>(fn: (req: NextRequest, ctx: BffContext, ...rest: A) => Promise<Response>) =>
  async (req: NextRequest, ...rest: A): Promise<Response> => {
    const ctx = buildContext(req.headers, req.cookies.get(SESSION_COOKIE)?.value ?? null);
    try {
      return await fn(req, ctx, ...rest);
    } catch (e) {
      if (e instanceof Response) return e;
      return errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong', ctx.requestId);
    }
  };

const parseOrReject = <T>(
  ctx: BffContext,
  schema: z.ZodType<T>,
  value: unknown,
  [status, code, message]: readonly [number, ErrorCode, string],
): T => {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  throw errorResponse(status, code, message, ctx.requestId);
};

const INVALID_INPUT = [400, 'VALIDATION_FAILED', 'Please check the highlighted fields'] as const;

/** JSON body parsed with `schema`. Other content types are rejected (no form posts). */
export const readBody = async <T>(
  req: NextRequest,
  ctx: BffContext,
  schema: z.ZodType<T>,
): Promise<T> => {
  const isJson = req.headers.get('content-type')?.includes('application/json') ?? false;
  const json: unknown = isJson ? await req.json().catch(() => null) : null;
  return parseOrReject(ctx, schema, json, INVALID_INPUT);
};

export const readQuery = <T>(req: NextRequest, ctx: BffContext, schema: z.ZodType<T>): T =>
  parseOrReject(ctx, schema, Object.fromEntries(req.nextUrl.searchParams), INVALID_INPUT);

/** Mutations carry one UUID Idempotency-Key per user intent; the BFF forwards it. */
export const readIdempotencyKey = (req: NextRequest, ctx: BffContext): string =>
  parseOrReject(ctx, idempotencyKeySchema, req.headers.get('idempotency-key'), [
    400,
    'IDEMPOTENCY_KEY_REQUIRED',
    'Idempotency-Key header (UUID) is required',
  ]);

// An id that isn't well-formed is simply not found (no existence leak).
export const parseOrderId = (ctx: BffContext, id: string) =>
  parseOrReject(ctx, orderIdSchema, id, [404, 'ORDER_NOT_FOUND', 'Order not found']);

export const parseProductId = (ctx: BffContext, id: string) =>
  parseOrReject(ctx, productIdSchema, id, [404, 'PRODUCT_NOT_FOUND', 'Product not found']);

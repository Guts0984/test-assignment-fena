import 'server-only';
import { type ErrorBody, errorBodySchema } from '@fena/api-schema';
import { err, ok, type Result } from '@fena/domain';
import type { z } from 'zod';
import { serverEnv } from '@/shared/config';
import type { BffContext } from './context';

export type UpstreamError = {
  readonly status: number;
  readonly body: ErrorBody;
  readonly retryAfter: string | null;
};

type Call<T> = {
  readonly method: 'GET' | 'POST' | 'DELETE';
  /** Path below ORDERS_API_URL, e.g. `/orders/quote`. */
  readonly path: string;
  readonly body?: unknown;
  readonly schema: z.ZodType<T>;
  readonly idempotencyKey?: string | undefined;
};

const failure = (
  status: number,
  code: ErrorBody['error']['code'],
  message: string,
  requestId: string,
): UpstreamError => ({ status, body: { error: { code, message }, requestId }, retryAfter: null });

/** Headers the Orders API needs: BFF trust, customer session, client IP, tracing. */
export const upstreamHeaders = (ctx: BffContext, idempotencyKey?: string): Headers => {
  const h = new Headers({
    'X-Internal-Token': serverEnv().INTERNAL_API_TOKEN,
    'X-Request-Id': ctx.requestId,
    Accept: 'application/json',
  });
  if (ctx.clientIp !== null) h.set('X-Client-Ip', ctx.clientIp);
  if (ctx.sessionToken !== null) h.set('Authorization', `Session ${ctx.sessionToken}`);
  if (idempotencyKey !== undefined) h.set('Idempotency-Key', idempotencyKey);
  return h;
};

/**
 * The only way the web app talks to the Orders API (server-side). Responses are
 * zod-parsed; transport failures become UPSTREAM_UNAVAILABLE, never a crash.
 */
export const callOrdersApi = async <T>(
  ctx: BffContext,
  call: Call<T>,
): Promise<Result<T, UpstreamError>> => {
  const headers = upstreamHeaders(ctx, call.idempotencyKey);
  if (call.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${serverEnv().ORDERS_API_URL}${call.path}`, {
    method: call.method,
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
  }).catch(() => null);

  if (response === null) {
    return err(
      failure(503, 'UPSTREAM_UNAVAILABLE', 'The shop is temporarily unavailable', ctx.requestId),
    );
  }
  const json: unknown =
    response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorBodySchema.safeParse(json);
    return err(
      parsed.success
        ? {
            status: response.status,
            body: parsed.data,
            retryAfter: response.headers.get('retry-after'),
          }
        : failure(502, 'UPSTREAM_UNAVAILABLE', 'Unexpected response from the shop', ctx.requestId),
    );
  }
  const parsed = call.schema.safeParse(json);
  return parsed.success
    ? ok(parsed.data)
    : err(failure(502, 'UPSTREAM_UNAVAILABLE', 'Unexpected response from the shop', ctx.requestId));
};

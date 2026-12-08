import { type ErrorCode, errorBodySchema } from '@fena/api-schema';
import type { z } from 'zod';

/** Error thrown by `apiFetch` (an Error with the API code attached, for TanStack Query). */
export type ApiError = Error & {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown;
  readonly retryAfterSeconds: number | null;
  readonly requestId: string | null;
};

const apiError = (
  status: number,
  code: ErrorCode,
  message: string,
  extra: { details?: unknown; retryAfterSeconds?: number | null; requestId?: string | null } = {},
): ApiError =>
  Object.assign(new Error(message), {
    code,
    status,
    details: extra.details,
    retryAfterSeconds: extra.retryAfterSeconds ?? null,
    requestId: extra.requestId ?? null,
  });

export const isApiError = (e: unknown): e is ApiError =>
  e instanceof Error && 'code' in e && 'status' in e;

/**
 * Browser → same-origin BFF only (`/api/*`). Never the Orders API, never a token:
 * the session travels as an httpOnly cookie the browser can't read.
 */
export const apiFetch = async <T>(
  path: `/api/${string}`,
  options: {
    readonly method?: 'GET' | 'POST';
    readonly body?: unknown;
    readonly schema: z.ZodType<T>;
    readonly idempotencyKey?: string;
  },
): Promise<T> => {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.idempotencyKey !== undefined) headers.set('Idempotency-Key', options.idempotencyKey);
  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  }).catch(() => null);
  if (res === null) throw apiError(0, 'UPSTREAM_UNAVAILABLE', 'You appear to be offline');

  const json: unknown = res.status === 204 ? undefined : await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = errorBodySchema.safeParse(json);
    const retry = Number(res.headers.get('retry-after'));
    if (!parsed.success) throw apiError(res.status, 'INTERNAL_ERROR', 'Something went wrong');
    throw apiError(res.status, parsed.data.error.code, parsed.data.error.message, {
      details: parsed.data.error.details,
      retryAfterSeconds: Number.isFinite(retry) && retry > 0 ? retry : null,
      requestId: parsed.data.requestId ?? null,
    });
  }
  return options.schema.parse(json);
};

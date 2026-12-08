import 'server-only';
import { isIP } from 'node:net';

/** What every BFF → Orders API call carries (docs/client.md §2). */
export type BffContext = {
  readonly sessionToken: string | null;
  /** null when nginx didn't supply one: the API then refuses the request (no shared bucket). */
  readonly clientIp: string | null;
  readonly requestId: string;
};

export const SESSION_COOKIE = 'fena_sid';

/**
 * Client IP = `X-Real-IP`, which nginx always overwrites (never trust the browser's
 * X-Forwarded-For). Missing or invalid → null, never a made-up shared address: a
 * fallback like 127.0.0.1 would put every such caller into one lockout bucket.
 */
export const clientIpFrom = (headers: Headers): string | null => {
  const real = headers.get('x-real-ip')?.trim() ?? '';
  return isIP(real) === 0 ? null : real;
};

const REQUEST_ID = /^[\w.-]{1,128}$/;

export const requestIdFrom = (headers: Headers): string => {
  const incoming = headers.get('x-request-id') ?? '';
  return REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
};

export const buildContext = (headers: Headers, sessionToken: string | null): BffContext => ({
  sessionToken: sessionToken === '' ? null : sessionToken,
  clientIp: clientIpFrom(headers),
  requestId: requestIdFrom(headers),
});

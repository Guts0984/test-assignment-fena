import 'server-only';
import { NextResponse } from 'next/server';
import { serverEnv } from '../config/env';
import type { BffContext } from './context';
import { upstreamHeaders } from './orders-api';
import { clearSessionCookie, errorResponse } from './route';

/**
 * Streams an Orders API SSE endpoint through to the browser. The upstream request is
 * aborted when the browser disconnects, so no API connection outlives its tab.
 */
export const proxySse = async (
  ctx: BffContext,
  path: string,
  signal: AbortSignal,
): Promise<Response> => {
  const headers = upstreamHeaders(ctx);
  headers.set('Accept', 'text/event-stream');
  const upstream = await fetch(`${serverEnv().ORDERS_API_URL}${path}`, {
    headers,
    signal,
    cache: 'no-store',
  }).catch(() => null);
  if (upstream === null) {
    return errorResponse(
      503,
      'UPSTREAM_UNAVAILABLE',
      'Live updates are unavailable',
      ctx.requestId,
    );
  }
  if (upstream.status === 401) {
    return clearSessionCookie(
      errorResponse(401, 'UNAUTHENTICATED', 'Please sign in', ctx.requestId),
    );
  }
  if (!upstream.ok || upstream.body === null) {
    return errorResponse(
      502,
      'UPSTREAM_UNAVAILABLE',
      'Live updates are unavailable',
      ctx.requestId,
    );
  }
  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
};

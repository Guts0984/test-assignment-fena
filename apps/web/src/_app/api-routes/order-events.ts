import {
  clearSessionCookie,
  errorResponse,
  handle,
  upstreamHeaders,
} from '@/shared/api/index.server';
import { serverEnv } from '@/shared/config';

/**
 * Live order updates: the Orders API SSE stream, passed through to the browser. The
 * upstream request is aborted when the browser disconnects (`req.signal`).
 */
export const GET = handle(async (req, ctx) => {
  const headers = upstreamHeaders(ctx);
  headers.set('Accept', 'text/event-stream');
  const upstream = await fetch(`${serverEnv().ORDERS_API_URL}/orders/events`, {
    headers,
    signal: req.signal,
    cache: 'no-store',
  }).catch(() => null);

  if (upstream?.status === 401) {
    return clearSessionCookie(
      errorResponse(401, 'UNAUTHENTICATED', 'Please sign in', ctx.requestId),
    );
  }
  if (!upstream?.ok || upstream.body === null) {
    const status = upstream === null ? 503 : 502;
    return errorResponse(
      status,
      'UPSTREAM_UNAVAILABLE',
      'Live updates are unavailable',
      ctx.requestId,
    );
  }
  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', // nginx: flush each event, don't buffer the stream
    },
  });
});

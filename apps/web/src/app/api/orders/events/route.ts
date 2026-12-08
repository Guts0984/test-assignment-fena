import { contextFrom, handle } from '@/shared/bff/route';
import { proxySse } from '@/shared/bff/sse-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Live order updates: the Orders API SSE stream, proxied (aborted on disconnect). */
export const GET = handle((req) => proxySse(contextFrom(req), '/orders/events', req.signal));

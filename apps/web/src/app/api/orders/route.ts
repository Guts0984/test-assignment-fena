import { createOrderRequestSchema, listOrdersQuerySchema } from '@fena/contracts';
import { createOrder } from '@/features/checkout/server';
import { listOrders } from '@/features/orders/server';
import {
  contextFrom,
  csrfRejected,
  handle,
  idempotencyKeyOr400,
  isSameOrigin,
  readJson,
  respond,
  validationFailed,
} from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req) => {
  const ctx = contextFrom(req);
  const query = listOrdersQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return validationFailed(ctx);
  return respond(await listOrders(ctx, query.data));
});

export const POST = handle(async (req) => {
  const ctx = contextFrom(req);
  if (!isSameOrigin(req)) return csrfRejected(ctx);
  const idem = idempotencyKeyOr400(req, ctx);
  if ('response' in idem) return idem.response;
  const body = await readJson(req, createOrderRequestSchema);
  if (body === null) return validationFailed(ctx);
  return respond(await createOrder(ctx, body, idem.key), 201);
});

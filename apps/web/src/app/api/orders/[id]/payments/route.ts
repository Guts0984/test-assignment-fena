import { orderIdSchema, payRequestSchema } from '@fena/contracts';
import { payOrder } from '@/features/payments/server';
import {
  contextFrom,
  csrfRejected,
  handle,
  idempotencyKeyOr400,
  isSameOrigin,
  orderNotFound,
  readJson,
  respond,
  validationFailed,
} from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req, { params }: RouteContext<'/api/orders/[id]/payments'>) => {
  const ctx = contextFrom(req);
  if (!isSameOrigin(req)) return csrfRejected(ctx);
  const id = orderIdSchema.safeParse((await params).id);
  if (!id.success) return orderNotFound(ctx);
  const idem = idempotencyKeyOr400(req, ctx);
  if ('response' in idem) return idem.response;
  const body = await readJson(req, payRequestSchema);
  if (body === null) return validationFailed(ctx);
  return respond(await payOrder(ctx, id.data, body, idem.key));
});

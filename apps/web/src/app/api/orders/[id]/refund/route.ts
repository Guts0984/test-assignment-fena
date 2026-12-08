import { orderIdSchema } from '@fena/contracts';
import { requestRefund } from '@/features/payments/server';
import {
  contextFrom,
  csrfRejected,
  handle,
  idempotencyKeyOr400,
  isSameOrigin,
  orderNotFound,
  respond,
} from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req, { params }: RouteContext<'/api/orders/[id]/refund'>) => {
  const ctx = contextFrom(req);
  if (!isSameOrigin(req)) return csrfRejected(ctx);
  const id = orderIdSchema.safeParse((await params).id);
  if (!id.success) return orderNotFound(ctx);
  const idem = idempotencyKeyOr400(req, ctx);
  if ('response' in idem) return idem.response;
  return respond(await requestRefund(ctx, id.data, idem.key), 202);
});

import {
  handle,
  parseOrderId,
  readIdempotencyKey,
  requestRefund,
  respond,
} from '@/shared/api/index.server';

export const POST = handle(
  async (req, ctx, { params }: RouteContext<'/api/orders/[id]/refund'>) => {
    const id = parseOrderId(ctx, (await params).id);
    return respond(await requestRefund(ctx, id, readIdempotencyKey(req, ctx)), 202);
  },
);

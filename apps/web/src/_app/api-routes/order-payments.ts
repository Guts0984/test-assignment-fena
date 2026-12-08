import { payRequestSchema } from '@fena/api-schema';
import {
  handle,
  parseOrderId,
  payOrder,
  readBody,
  readIdempotencyKey,
  respond,
} from '@/shared/api/index.server';

export const POST = handle(
  async (req, ctx, { params }: RouteContext<'/api/orders/[id]/payments'>) => {
    const id = parseOrderId(ctx, (await params).id);
    const key = readIdempotencyKey(req, ctx);
    const body = await readBody(req, ctx, payRequestSchema);
    return respond(await payOrder(ctx, id, body, key));
  },
);

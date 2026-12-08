import { getOrder, handle, parseOrderId, respond } from '@/shared/api/index.server';

export const GET = handle(async (_req, ctx, { params }: RouteContext<'/api/views/order/[id]'>) =>
  respond(await getOrder(ctx, parseOrderId(ctx, (await params).id))),
);

import { orderIdSchema } from '@fena/contracts';
import { getOrder } from '@/features/orders/server';
import { contextFrom, handle, orderNotFound, respond } from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req, { params }: RouteContext<'/api/views/order/[id]'>) => {
  const ctx = contextFrom(req);
  const id = orderIdSchema.safeParse((await params).id);
  if (!id.success) return orderNotFound(ctx);
  return respond(await getOrder(ctx, id.data));
});

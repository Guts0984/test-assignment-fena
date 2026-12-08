import { productIdSchema } from '@fena/contracts';
import { getProduct } from '@/features/catalog/server';
import { contextFrom, errorResponse, handle, respond } from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req, { params }: RouteContext<'/api/products/[id]'>) => {
  const ctx = contextFrom(req);
  const id = productIdSchema.safeParse((await params).id);
  if (!id.success)
    return errorResponse(404, 'PRODUCT_NOT_FOUND', 'Product not found', ctx.requestId);
  return respond(await getProduct(ctx, id.data));
});

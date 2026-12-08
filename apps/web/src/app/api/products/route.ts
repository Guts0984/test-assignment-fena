import { listProductsQuerySchema } from '@fena/contracts';
import { listProducts } from '@/features/catalog/server';
import { contextFrom, handle, respond, validationFailed } from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req) => {
  const ctx = contextFrom(req);
  const query = listProductsQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return validationFailed(ctx);
  return respond(await listProducts(ctx, query.data));
});

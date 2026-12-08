import { listProductsQuerySchema } from '@fena/api-schema';
import { handle, listProducts, readQuery, respond } from '@/shared/api/index.server';

export const GET = handle(async (req, ctx) =>
  respond(await listProducts(ctx, readQuery(req, ctx, listProductsQuerySchema))),
);

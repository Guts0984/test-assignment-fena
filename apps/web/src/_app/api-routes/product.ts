import { getProduct, handle, parseProductId, respond } from '@/shared/api/index.server';

// Pages load products server-side; this one is used by the E2E helpers (apps/e2e/support/shop.ts).
export const GET = handle(async (_req, ctx, { params }: RouteContext<'/api/products/[id]'>) =>
  respond(await getProduct(ctx, parseProductId(ctx, (await params).id))),
);

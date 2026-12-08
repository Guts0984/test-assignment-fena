import { createOrderRequestSchema, listOrdersQuerySchema } from '@fena/api-schema';
import {
  createOrder,
  handle,
  listOrders,
  readBody,
  readIdempotencyKey,
  readQuery,
  respond,
} from '@/shared/api/index.server';

export const GET = handle(async (req, ctx) =>
  respond(await listOrders(ctx, readQuery(req, ctx, listOrdersQuerySchema))),
);

export const POST = handle(async (req, ctx) => {
  const key = readIdempotencyKey(req, ctx);
  const body = await readBody(req, ctx, createOrderRequestSchema);
  return respond(await createOrder(ctx, body, key), 201);
});

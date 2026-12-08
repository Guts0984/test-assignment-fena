import { quoteRequestSchema } from '@fena/api-schema';
import { handle, quoteOrder, readBody, respond } from '@/shared/api/index.server';

export const POST = handle(async (req, ctx) =>
  respond(await quoteOrder(ctx, await readBody(req, ctx, quoteRequestSchema))),
);

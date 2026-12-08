import { quoteRequestSchema } from '@fena/contracts';
import { quoteOrder } from '@/features/cart/server';
import {
  contextFrom,
  csrfRejected,
  handle,
  isSameOrigin,
  readJson,
  respond,
  validationFailed,
} from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req) => {
  const ctx = contextFrom(req);
  if (!isSameOrigin(req)) return csrfRejected(ctx);
  const body = await readJson(req, quoteRequestSchema);
  if (body === null) return validationFailed(ctx);
  return respond(await quoteOrder(ctx, body));
});

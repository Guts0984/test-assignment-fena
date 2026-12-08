import { createOrderRequestSchema, idempotencyKeySchema } from '@fena/contracts';
import { createOrder } from '@/features/checkout/server';
import {
  contextFrom,
  csrfRejected,
  errorResponse,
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
  const key = idempotencyKeySchema.safeParse(req.headers.get('idempotency-key'));
  if (!key.success) {
    return errorResponse(
      400,
      'IDEMPOTENCY_KEY_REQUIRED',
      'Idempotency-Key header (UUID) is required',
      ctx.requestId,
    );
  }
  const body = await readJson(req, createOrderRequestSchema);
  if (body === null) return validationFailed(ctx);
  return respond(await createOrder(ctx, body, key.data), 201);
});

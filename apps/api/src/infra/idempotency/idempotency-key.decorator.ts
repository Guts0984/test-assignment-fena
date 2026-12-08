import { idempotencyKeySchema } from '@fena/api-schema';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../../common/errors/api.exception.js';

/** Required `Idempotency-Key: <uuid>` header on mutations (docs/api.md). */
export const IdempotencyKey = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const value = ctx.switchToHttp().getRequest<Request>().header('idempotency-key');
  if (value === undefined || value === '') throw new ApiException('IDEMPOTENCY_KEY_REQUIRED');
  const parsed = idempotencyKeySchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiException('VALIDATION_FAILED', {
      issues: [{ path: 'Idempotency-Key', message: 'Must be a UUID' }],
    });
  }
  return parsed.data.toLowerCase();
});

import { idempotencyKeySchema } from '@fena/contracts';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { DomainException } from '../exceptions/domain.exception.js';

/** Required `Idempotency-Key: <uuid>` header on mutations (docs/api.md). */
export const IdempotencyKey = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const value = ctx.switchToHttp().getRequest<Request>().header('idempotency-key');
  if (value === undefined || value === '') throw new DomainException('IDEMPOTENCY_KEY_REQUIRED');
  const parsed = idempotencyKeySchema.safeParse(value);
  if (!parsed.success) {
    throw new DomainException('VALIDATION_FAILED', {
      issues: [{ path: 'Idempotency-Key', message: 'Must be a UUID' }],
    });
  }
  return parsed.data.toLowerCase();
});

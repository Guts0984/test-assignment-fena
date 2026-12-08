import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Env } from '../../config/env.schema.js';
import { SKIP_INTERNAL_TOKEN } from '../decorators/skip-internal-token.decorator.js';
import { DomainException } from '../exceptions/domain.exception.js';
import { createInternalTokenVerifier } from './internal-token.js';

/**
 * Global guard: the Orders API serves only the BFF. Every routed request must carry
 * the shared secret (constant-time compare). configureApp adds the same check before
 * routing so unknown paths can't be probed either.
 */
@Injectable()
export class InternalTokenGuard implements CanActivate {
  private readonly logger = new Logger(InternalTokenGuard.name);
  private readonly verify: ReturnType<typeof createInternalTokenVerifier>;

  constructor(
    private readonly reflector: Reflector,
    config: ConfigService<Env, true>,
  ) {
    this.verify = createInternalTokenVerifier(config.get('INTERNAL_API_TOKEN', { infer: true }));
  }

  canActivate(context: ExecutionContext): boolean {
    const skip = this.reflector.getAllAndOverride<boolean | undefined>(SKIP_INTERNAL_TOKEN, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip === true) return true;

    const req = context.switchToHttp().getRequest<Request>();
    if (this.verify(req.headers['x-internal-token'])) return true;

    this.logger.warn(
      { event: 'internal_token_rejected', path: req.originalUrl },
      'rejected call without valid internal token',
    );
    throw new DomainException('UNAUTHENTICATED');
  }
}

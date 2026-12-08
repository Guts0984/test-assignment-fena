import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { normaliseClientIp } from './client-ip.js';

export const IS_PUBLIC = 'isPublic';
/** Route needs no customer session (login, health). The internal token still applies. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC, true);

export type AuthedRequest = Request & { customer?: CustomerRow; sessionToken?: string };

/** The signed-in customer resolved by SessionGuard. */
export const CurrentCustomer = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): CustomerRow => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (req.customer === undefined) throw new DomainException('UNAUTHENTICATED');
    return req.customer;
  },
);

export const CurrentSessionToken = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (req.sessionToken === undefined) throw new DomainException('UNAUTHENTICATED');
    return req.sessionToken;
  },
);

/**
 * Client IP forwarded by the BFF in X-Client-Ip (trusted only because the internal
 * token passed). Missing/invalid → 400: never fall back to a shared key such as the
 * BFF's own address, which would let one attacker lock out everyone.
 */
export const ClientIp = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const ip = normaliseClientIp(req.headers['x-client-ip']);
  if (ip === null) {
    throw new DomainException('VALIDATION_FAILED', {
      issues: [{ path: 'X-Client-Ip', message: 'A valid client IP header is required' }],
    });
  }
  return ip;
});

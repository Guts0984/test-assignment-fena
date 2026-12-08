import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import { CustomersRepository } from '../customers/customers.repository.js';
import { type AuthedRequest, IS_PUBLIC } from './auth.decorators.js';
import { SessionService } from './session.service.js';

const SCHEME = /^Session ([A-Za-z0-9_-]{1,128})$/;

/** Global guard (after InternalTokenGuard): `Authorization: Session <token>` → req.customer. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly customers: CustomersRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic === true) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = SCHEME.exec(req.headers.authorization ?? '')?.[1];
    if (token === undefined) throw new DomainException('UNAUTHENTICATED');

    const session = await this.sessions.resolve(token);
    if (session === null) throw new DomainException('UNAUTHENTICATED');
    const customer = await this.customers.findById(session.customerId);
    if (customer === null) throw new DomainException('UNAUTHENTICATED');

    req.customer = customer;
    req.sessionToken = token;
    return true;
  }
}

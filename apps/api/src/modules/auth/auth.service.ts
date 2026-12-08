import type { LoginRequest, SessionResponse } from '@fena/contracts';
import { Injectable, Logger } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import { toCustomerView } from '../customers/customers.mapper.js';
import { CustomersRepository } from '../customers/customers.repository.js';
import { LockoutService } from './lockout.service.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';

const maskEmail = (email: string): string => email.replace(/^(.).*(@.*)$/, '$1***$2');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly customers: CustomersRepository,
    private readonly passwords: PasswordService,
    private readonly lockout: LockoutService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Order matters: reserve an attempt slot first (atomic, so a locked pair or a parallel
   * burst never reaches argon2, even with the right password), then constant-cost
   * verification. Failures keep their slot; success gives it back.
   */
  async login({ email, password }: LoginRequest, ip: string): Promise<SessionResponse> {
    const lock = await this.lockout.acquire(email, ip);
    if (!lock.allowed) {
      this.logger.warn(
        { event: 'login_locked', email: maskEmail(email), ip },
        'login blocked by lockout',
      );
      throw new DomainException('TOO_MANY_ATTEMPTS', { retryAfterSeconds: lock.retryAfterSeconds });
    }

    const customer = await this.customers.findByEmail(email);
    const valid =
      customer === null
        ? await this.passwords.verifyDummy(password)
        : await this.passwords.verify(customer.passwordHash, password);

    if (customer === null || !valid) {
      this.logger.warn({ event: 'login_failed', email: maskEmail(email), ip }, 'login failed');
      throw new DomainException('INVALID_CREDENTIALS');
    }

    await this.lockout.releaseOnSuccess(email, ip);
    const session = await this.sessions.create(customer.id);
    this.logger.log({ event: 'login_succeeded', customerId: customer.id }, 'login succeeded');
    return {
      sessionToken: session.token,
      expiresAt: session.expiresAt.toISOString(),
      customer: toCustomerView(customer),
    };
  }

  logout(token: string): Promise<void> {
    return this.sessions.revoke(token);
  }
}

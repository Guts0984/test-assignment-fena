import { Injectable } from '@nestjs/common';

/**
 * The current time, injected instead of calling `new Date()` directly.
 *
 * Business rules depend on "now": payment deadlines, order expiry, refunds, login lockout
 * windows, session expiry. Taking the time as a dependency makes it an input like any other.
 * A use case reads it once and passes it on, so every timestamp in one transaction is
 * identical. The pure functions in @fena/domain receive it as an argument. Integration tests
 * swap in a controllable clock to hit exact instants, e.g. a payment at the deadline itself.
 */
@Injectable()
export class ClockService {
  now(): Date {
    return new Date();
  }
}

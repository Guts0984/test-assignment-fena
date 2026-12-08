import type { ErrorCode } from '@fena/contracts';
import { ERROR_MESSAGES } from '@fena/contracts';
import type { DomainError } from '@fena/domain';

/**
 * The one exception services throw for business/protocol errors. The global
 * filter maps `code` → HTTP status and the `{ error, requestId }` body.
 */
export class DomainException extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: unknown,
    message?: string,
  ) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = 'DomainException';
  }

  /** Lift a pure-domain `err(...)` value into an exception. */
  static from(error: DomainError): DomainException {
    return new DomainException(error.code, error.details);
  }
}

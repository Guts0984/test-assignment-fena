import type { ErrorCode } from '@fena/api-schema';
import { ERROR_MESSAGES } from '@fena/api-schema';
import type { DomainError } from '@fena/domain';

/**
 * The one exception the API throws for business and protocol errors. The global
 * filter maps `code` → HTTP status and the `{ error, requestId }` body.
 */
export class ApiException extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: unknown,
    message?: string,
  ) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = 'ApiException';
  }

  /** Lift a pure-domain `err(...)` value into an exception. */
  static from(error: DomainError): ApiException {
    return new ApiException(error.code, error.details);
  }
}

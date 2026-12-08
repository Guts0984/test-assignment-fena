import type { DomainError } from './errors.js';
import { err, ok, type Result } from './result.js';

/** Emails compare trimmed and case-insensitively (the DB column is citext). */
export const normaliseEmail = (email: string): string => email.trim().toLowerCase();

/**
 * Checkout email check [R-AUTH-2], in this order: the entered email must belong to a
 * customer (else CUSTOMER_NOT_FOUND), and that customer must be the signed-in one
 * (else EMAIL_MISMATCH).
 */
export const checkCheckoutEmail = (input: {
  readonly entered: string;
  readonly accountEmail: string;
  readonly enteredBelongsToACustomer: boolean;
}): Result<string, DomainError> => {
  if (!input.enteredBelongsToACustomer) return err({ code: 'CUSTOMER_NOT_FOUND' });
  if (normaliseEmail(input.entered) !== normaliseEmail(input.accountEmail)) {
    return err({ code: 'EMAIL_MISMATCH' });
  }
  return ok(normaliseEmail(input.entered));
};

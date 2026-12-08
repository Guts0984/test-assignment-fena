import type { DomainErrorCode } from '@fena/domain';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_MESSAGES, errorBodySchema, type ErrorCode } from './errors.js';

describe('error codes', () => {
  it('include every domain error code (compile-time + runtime)', () => {
    const domainCodes = [
      'INVALID_ORDER_ITEMS',
      'PRODUCT_NOT_FOUND',
      'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
      'COUPON_NOT_FOUND',
      'COUPON_EXPIRED',
      'COUPON_ALREADY_USED',
      'COUPON_NOT_APPLICABLE',
      'ORDER_NOT_PAYABLE',
      'ORDER_EXPIRED',
      'ORDER_NOT_REFUNDABLE',
      'INVALID_TRANSITION',
    ] as const satisfies readonly DomainErrorCode[];
    // If the domain adds a code, this assignment stops compiling until contracts knows it.
    const asApiCodes: readonly ErrorCode[] = domainCodes satisfies readonly DomainErrorCode[];
    expect(asApiCodes.every((c) => ERROR_CODES.includes(c))).toBe(true);
  });

  it('have a message for every code', () => {
    expect(Object.keys(ERROR_MESSAGES).sort()).toEqual([...ERROR_CODES].sort());
  });

  it('parse the wire error shape and reject unknown codes', () => {
    expect(
      errorBodySchema.safeParse({
        error: { code: 'ORDER_NOT_FOUND', message: 'x' },
        requestId: 'r',
      }).success,
    ).toBe(true);
    expect(errorBodySchema.safeParse({ error: { code: 'NOPE', message: 'x' } }).success).toBe(
      false,
    );
  });
});

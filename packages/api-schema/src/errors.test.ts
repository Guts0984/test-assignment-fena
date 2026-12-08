import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_MESSAGES, errorBodySchema } from './errors.js';

describe('error codes', () => {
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

import { ERROR_CODES } from '@fena/contracts';
import { describe, expect, it } from 'vitest';
import { ERROR_HTTP_STATUS } from './error-http-map.js';

describe('ERROR_HTTP_STATUS', () => {
  it('maps every error code to a 4xx/5xx status', () => {
    expect(
      ERROR_CODES.every((code) => ERROR_HTTP_STATUS[code] >= 400 && ERROR_HTTP_STATUS[code] < 600),
    ).toBe(true);
  });

  it.each([
    ['ORDER_NOT_FOUND', 404],
    ['INSUFFICIENT_STOCK', 409],
    ['ORDER_NOT_PAYABLE', 409],
    ['EMAIL_MISMATCH', 422],
    ['TOO_MANY_ATTEMPTS', 429],
  ] as const)('%s → %i (docs/api.md)', (code, status) => {
    expect(ERROR_HTTP_STATUS[code]).toBe(status);
  });
});

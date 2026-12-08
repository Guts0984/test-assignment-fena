import { describe, expect, it } from 'vitest';
import { checkCheckoutEmail, normaliseEmail } from './identity.js';

describe('checkCheckoutEmail [R-AUTH-2]', () => {
  const account = 'alice@example.com';

  it('accepts the account email, trimmed and case-insensitively', () => {
    expect(
      checkCheckoutEmail({
        entered: '  Alice@Example.COM ',
        accountEmail: account,
        enteredBelongsToACustomer: true,
      }),
    ).toEqual({ ok: true, value: 'alice@example.com' });
  });

  it('reports CUSTOMER_NOT_FOUND before EMAIL_MISMATCH', () => {
    const r = checkCheckoutEmail({
      entered: 'nobody@example.com',
      accountEmail: account,
      enteredBelongsToACustomer: false,
    });
    expect(r).toEqual({ ok: false, error: { code: 'CUSTOMER_NOT_FOUND' } });
  });

  it("rejects another customer's email with EMAIL_MISMATCH", () => {
    const r = checkCheckoutEmail({
      entered: 'liam@example.ie',
      accountEmail: account,
      enteredBelongsToACustomer: true,
    });
    expect(r).toEqual({ ok: false, error: { code: 'EMAIL_MISMATCH' } });
  });

  it('normalises emails', () => {
    expect(normaliseEmail(' A@B.ie ')).toBe('a@b.ie');
  });
});

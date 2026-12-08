import { describe, expect, it } from 'vitest';
import { DELIVERY_COUNTRIES } from './market.js';
import { vatRateBp } from './vat.js';

describe('vatRateBp [R-VAT-1]', () => {
  it.each([
    { country: 'GB' as const, bp: 2000 },
    { country: 'IE' as const, bp: 2300 },
  ])('$country standard rate is $bp bp', ({ country, bp }) => {
    expect(vatRateBp(country)).toBe(bp);
  });

  it('has a rate for every supported delivery country', () => {
    expect(DELIVERY_COUNTRIES.map(vatRateBp).every((bp) => Number.isInteger(bp) && bp > 0)).toBe(
      true,
    );
  });
});

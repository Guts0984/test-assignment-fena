import { describe, expect, it } from 'vitest';
import { basisPointsOf, formatMoney, percentOf, roundHalfUp, sumMinor } from './money.js';

describe('roundHalfUp [R-CALC-1]', () => {
  it.each([
    { a: 1, b: 1, d: 2, expected: 1 }, // 0.5 → 1
    { a: 1, b: 1, d: 3, expected: 0 }, // 0.333 → 0
    { a: 2, b: 1, d: 3, expected: 1 }, // 0.667 → 1
    { a: 3, b: 1, d: 2, expected: 2 }, // 1.5 → 2
    { a: 5, b: 1, d: 2, expected: 3 }, // 2.5 → 3 (not banker's rounding)
    { a: 0, b: 2000, d: 10_000, expected: 0 },
    { a: 1999, b: 2300, d: 10_000, expected: 460 }, // 459.77 → 460
    { a: 9_007_199_254, b: 2300, d: 10_000, expected: 2_071_655_828 }, // large, exact
  ])('roundHalfUp($a × $b / $d) = $expected', ({ a, b, d, expected }) => {
    expect(roundHalfUp(a, b, d)).toBe(expected);
  });
});

describe('percentOf (coupon discount) [R-CALC-2]', () => {
  it.each([
    { pct: 20, net: 50000, expected: 10000 },
    { pct: 15, net: 1999, expected: 300 }, // 299.85 → 300
    { pct: 10, net: 5, expected: 1 }, // 0.5 → 1 (half-up)
    { pct: 10, net: 4, expected: 0 }, // 0.4 → 0
    { pct: 100, net: 777, expected: 777 },
  ])('$pct% of $net = $expected', ({ pct, net, expected }) => {
    expect(percentOf(net, pct)).toBe(expected);
  });
});

describe('basisPointsOf (VAT) [R-VAT-1]', () => {
  it.each([
    { amount: 40000, bp: 2000, expected: 8000 },
    { amount: 1999, bp: 2300, expected: 460 },
    { amount: 25, bp: 2000, expected: 5 },
    { amount: 2, bp: 2300, expected: 0 }, // 0.46 → 0
    { amount: 3, bp: 2300, expected: 1 }, // 0.69 → 1
  ])('$bp bp of $amount = $expected', ({ amount, bp, expected }) => {
    expect(basisPointsOf(amount, bp)).toBe(expected);
  });
});

describe('sumMinor', () => {
  it('sums integer amounts and is 0 for none', () => {
    expect(sumMinor([1, 2, 3])).toBe(6);
    expect(sumMinor([])).toBe(0);
  });
});

describe('formatMoney [R-CALC-4]', () => {
  it.each([
    { amount: 76800, currency: 'GBP' as const, expected: '£768.00' },
    { amount: 104900, currency: 'EUR' as const, expected: '€1,049.00' },
    { amount: 5, currency: 'GBP' as const, expected: '£0.05' },
  ])('formats $amount $currency as $expected', ({ amount, currency, expected }) => {
    expect(formatMoney(amount, currency)).toBe(expected);
  });
});

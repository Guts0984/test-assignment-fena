import { describe, expect, it } from 'vitest';
import { formatMoney, formatOrderNumber, formatVatRate } from './format.js';

describe('formatMoney [R-CALC-4]', () => {
  it.each([
    { amount: 76800, currency: 'GBP' as const, expected: '£768.00' },
    { amount: 104900, currency: 'EUR' as const, expected: '€1,049.00' },
    { amount: 5, currency: 'GBP' as const, expected: '£0.05' },
  ])('formats $amount $currency as $expected', ({ amount, currency, expected }) => {
    expect(formatMoney(amount, currency)).toBe(expected);
  });
});

describe('formatVatRate', () => {
  it('formats rates for display', () => {
    expect(formatVatRate(2000)).toBe('20%');
    expect(formatVatRate(2300)).toBe('23%');
    expect(formatVatRate(1350)).toBe('13.5%');
  });
});

describe('formatOrderNumber [R-ORD-2]', () => {
  it.each([
    { n: 123, expected: 'FN-000123' },
    { n: 1, expected: 'FN-000001' },
    { n: 1234567, expected: 'FN-1234567' },
  ])('$n → $expected', ({ n, expected }) => {
    expect(formatOrderNumber(n)).toBe(expected);
  });
});

// All money is integer minor units (pence / cent). Every rounding goes through here.
import type { Currency } from './market.js';

export type Minor = number;

/**
 * roundHalfUp(a × b / d) for non-negative integers [R-CALC-1]:
 * floor((2·a·b + d) / (2·d)). BigInt keeps it exact for any realistic size.
 */
export const roundHalfUp = (a: number, b: number, d: number): Minor => {
  const result = (2n * BigInt(a) * BigInt(b) + BigInt(d)) / (2n * BigInt(d));
  return Number(result);
};

/** pct% of an amount, rounded half-up (coupon discounts). */
export const percentOf = (amount: Minor, pct: number): Minor => roundHalfUp(amount, pct, 100);

/** Basis points of an amount, rounded half-up (VAT: 2000 bp = 20%). */
export const basisPointsOf = (amount: Minor, bp: number): Minor => roundHalfUp(amount, bp, 10_000);

export const sumMinor = (amounts: readonly Minor[]): Minor => amounts.reduce((a, b) => a + b, 0);

const LOCALE: Readonly<Record<Currency, string>> = { GBP: 'en-GB', EUR: 'en-IE' };

/** Display formatting [R-CALC-4]: £768.00 / €1,049.00. */
export const formatMoney = (amount: Minor, currency: Currency): string =>
  new Intl.NumberFormat(LOCALE[currency], { style: 'currency', currency }).format(amount / 100);

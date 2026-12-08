// Display formatting shared by the web UI and the confirmation emails.
import type { Currency } from './market.js';
import type { Minor } from './money.js';

const LOCALE: Readonly<Record<Currency, string>> = { GBP: 'en-GB', EUR: 'en-IE' };

/** £768.00 / €1,049.00 [R-CALC-4]. */
export const formatMoney = (amount: Minor, currency: Currency): string =>
  new Intl.NumberFormat(LOCALE[currency], { style: 'currency', currency }).format(amount / 100);

/** 2000 → "20%", 2300 → "23%" (non-integer rates keep their decimals). */
export const formatVatRate = (bp: number): string => `${String(bp / 100)}%`;

/** 123 → "FN-000123" [R-ORD-2]. */
export const formatOrderNumber = (n: number): string => `FN-${String(n).padStart(6, '0')}`;

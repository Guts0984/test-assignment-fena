import type { DeliveryCountry } from './market.js';

/**
 * Standard VAT by delivery country, in basis points [R-VAT-1]. Single place to
 * change (assumption A14: prod would use a dated tax table / tax service).
 */
const VAT_RATE_BP = { GB: 2000, IE: 2300 } as const satisfies Record<DeliveryCountry, number>;

export const vatRateBp = (country: DeliveryCountry): number => VAT_RATE_BP[country];

/** 2000 → "20%", 2300 → "23%" (non-integer rates keep their decimals). */
export const formatVatRate = (bp: number): string => `${String(bp / 100)}%`;

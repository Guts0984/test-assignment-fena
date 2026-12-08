import type { DeliveryCountry } from './market.js';

/**
 * Standard VAT by delivery country, in basis points [R-VAT-1]. Single place to
 * change (assumption A14: prod would use a dated tax table / tax service).
 */
const VAT_RATE_BP = { GB: 2000, IE: 2300 } as const satisfies Record<DeliveryCountry, number>;

export const vatRateBp = (country: DeliveryCountry): number => VAT_RATE_BP[country];

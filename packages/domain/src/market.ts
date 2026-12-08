export const DELIVERY_COUNTRIES = ['GB', 'IE'] as const;
export type DeliveryCountry = (typeof DELIVERY_COUNTRIES)[number];

export const CURRENCIES = ['GBP', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const PRODUCT_CATEGORIES = ['furniture', 'electronics'] as const;
/** `null` = uncategorised (brief §6.2). */
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number] | null;

import type { Currency, DeliveryCountry } from '@fena/domain';
import { formatVatRate, vatRateBp } from '@fena/domain';

export const COUNTRY_META: Readonly<Record<DeliveryCountry, { flag: string; name: string }>> = {
  GB: { flag: '🇬🇧', name: 'United Kingdom' },
  IE: { flag: '🇮🇪', name: 'Ireland' },
};

export const vatLabel = (country: DeliveryCountry): string => formatVatRate(vatRateBp(country));

export const CURRENCY_SYMBOL: Readonly<Record<Currency, string>> = { GBP: '£', EUR: '€' };

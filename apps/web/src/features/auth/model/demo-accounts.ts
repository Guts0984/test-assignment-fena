import type { Currency, DeliveryCountry } from '@fena/domain';

/** Seeded customers (docs/db.md §5) — shown on the login page for the demo. */
export type DemoAccount = {
  readonly name: string;
  readonly email: string;
  readonly country: DeliveryCountry;
  readonly currency: Currency;
  readonly note: string;
};

export const DEMO_PASSWORD = 'Password123!';

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    name: 'Alice Morgan',
    email: 'alice@example.com',
    country: 'GB',
    currency: 'GBP',
    note: 'Furniture & global coupons',
  },
  {
    name: "Liam O'Brien",
    email: 'liam@example.ie',
    country: 'IE',
    currency: 'EUR',
    note: 'Electronics coupon',
  },
  {
    name: 'Sophie Turner',
    email: 'sophie@example.com',
    country: 'GB',
    currency: 'EUR',
    note: 'UK delivery, pays in EUR',
  },
  {
    name: 'Ciara Walsh',
    email: 'ciara@example.ie',
    country: 'IE',
    currency: 'GBP',
    note: 'Irish VAT, pays in GBP',
  },
];

import type { ProductView } from '@fena/api-schema';
import { type Availability, type Currency, isPurchasable, ORDER_LIMITS } from '@fena/domain';

export type Tone = 'success' | 'warning' | 'info' | 'destructive' | 'muted';

export type AvailabilityMeta = {
  readonly label: string;
  readonly tone: Tone;
  readonly purchasable: boolean;
  /** Why the product can't be added (tooltip on the disabled button); null when it can. */
  readonly reason: string | null;
};

/** Catalogue badge + add-button state for one product, in the customer's currency [R-STOCK-1]. */
export const availabilityMeta = (
  availability: Availability,
  remaining: number | null,
  currency: Currency,
): AvailabilityMeta => {
  const purchasable = isPurchasable(availability);
  const byAvailability: Readonly<Record<Availability, Omit<AvailabilityMeta, 'purchasable'>>> = {
    available: { label: 'In stock', tone: 'success', reason: null },
    low_stock: {
      label: remaining === null ? 'Low stock' : `Only ${String(remaining)} left`,
      tone: 'warning',
      reason: null,
    },
    backorder: { label: 'Backorder — ships later', tone: 'info', reason: null },
    out_of_stock: { label: 'Out of stock', tone: 'destructive', reason: 'Out of stock' },
    not_sold_in_currency: {
      label: `Not available in ${currency}`,
      tone: 'muted',
      reason: `Not available in ${currency}`,
    },
  };
  return { ...byAvailability[availability], purchasable };
};

/** Most units one cart line may hold: the order limit, capped by stock unless backorder. */
export const maxQuantityFor = (product: Pick<ProductView, 'stock'>): number =>
  Math.max(
    0,
    Math.min(ORDER_LIMITS.maxQuantity, product.stock.remaining ?? ORDER_LIMITS.maxQuantity),
  );

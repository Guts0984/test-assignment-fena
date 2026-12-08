import type { ErrorCode } from '@fena/api-schema';
import { z } from 'zod';

/** Where on the checkout a failed order is explained. */
export type CheckoutErrorField = 'email' | 'coupon' | 'items' | 'form';

export type CheckoutError = {
  readonly field: CheckoutErrorField;
  readonly message: string;
  /** Per-product messages for INSUFFICIENT_STOCK / unavailable products. */
  readonly lines: Readonly<Record<string, string>>;
};

const shortfallsSchema = z.object({
  items: z.array(z.object({ productId: z.string(), requested: z.number(), available: z.number() })),
});
const productIdsSchema = z.object({ productIds: z.array(z.string()) });

const NONE: Readonly<Record<string, string>> = {};

/** Order-create error → inline message next to the thing the customer can fix. */
export const checkoutErrorFor = (
  code: ErrorCode,
  details: unknown,
  accountEmail: string,
): CheckoutError => {
  switch (code) {
    case 'CUSTOMER_NOT_FOUND':
      return {
        field: 'email',
        message: `No customer uses this email. Use the email on your account (${accountEmail}).`,
        lines: NONE,
      };
    case 'EMAIL_MISMATCH':
      return {
        field: 'email',
        message: `Use the email on your account (${accountEmail}).`,
        lines: NONE,
      };
    case 'COUPON_NOT_FOUND':
      return { field: 'coupon', message: 'This coupon is not on your account.', lines: NONE };
    case 'COUPON_EXPIRED':
      return { field: 'coupon', message: 'This coupon has expired.', lines: NONE };
    case 'COUPON_ALREADY_USED':
      return { field: 'coupon', message: 'This coupon has already been used.', lines: NONE };
    case 'COUPON_NOT_APPLICABLE':
      return {
        field: 'coupon',
        message: 'This coupon doesn’t apply to anything in your cart.',
        lines: NONE,
      };
    case 'INSUFFICIENT_STOCK': {
      const parsed = shortfallsSchema.safeParse(details);
      return {
        field: 'items',
        message: 'Some items no longer have enough stock. Adjust the quantities and try again.',
        lines: parsed.success
          ? Object.fromEntries(
              parsed.data.items.map((s) => [
                s.productId,
                s.available === 0 ? 'Now out of stock' : `Only ${String(s.available)} available`,
              ]),
            )
          : NONE,
      };
    }
    case 'PRODUCT_NOT_FOUND':
    case 'PRODUCT_NOT_AVAILABLE_IN_CURRENCY': {
      const parsed = productIdsSchema.safeParse(details);
      return {
        field: 'items',
        message: 'Some items can no longer be bought. Remove them to continue.',
        lines: parsed.success
          ? Object.fromEntries(parsed.data.productIds.map((id) => [id, 'No longer available']))
          : NONE,
      };
    }
    case 'INVALID_ORDER_ITEMS':
      return { field: 'items', message: 'Your cart has invalid quantities.', lines: NONE };
    case 'UPSTREAM_UNAVAILABLE':
      return {
        field: 'form',
        // Not "not placed": on a timeout the API may already have committed the order.
        // Retrying re-sends the same idempotency key, so it can never create a second one.
        message:
          'We couldn’t confirm your order — the shop didn’t answer in time. Try again: if it already went through, you won’t get a duplicate.',
        lines: NONE,
      };
    case 'RATE_LIMITED':
      return {
        field: 'form',
        message: 'Too many requests. Wait a moment and try again.',
        lines: NONE,
      };
    default:
      return {
        field: 'form',
        message: 'We couldn’t place your order. Please try again.',
        lines: NONE,
      };
  }
};

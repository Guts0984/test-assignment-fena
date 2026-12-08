// The only place order totals are computed [CLAUDE.md invariant]. Used by the API
// (quote + create) and by the web checkout preview.
import type { Product } from './catalog.js';
import { priceFor } from './catalog.js';
import { appliesToCategory, evaluateCoupon, type Coupon, type CouponRejection } from './coupons.js';
import type { DomainError } from './errors.js';
import type { CustomerId, ProductId } from './ids.js';
import type { Currency, DeliveryCountry, ProductCategory } from './market.js';
import { basisPointsOf, percentOf, sumMinor, type Minor } from './money.js';
import { err, ok, type Result } from './result.js';
import { vatRateBp } from './vat.js';

export const ORDER_LIMITS = { maxLines: 20, minQuantity: 1, maxQuantity: 20 } as const;

export type OrderItemInput = { readonly productId: ProductId; readonly quantity: number };

export type PricedLine = {
  readonly productId: ProductId;
  readonly name: string;
  readonly category: ProductCategory;
  readonly unitPriceMinor: Minor;
  readonly quantity: number;
  readonly netMinor: Minor;
  readonly discountMinor: Minor;
  readonly vatMinor: Minor;
  readonly totalMinor: Minor;
  readonly couponApplied: boolean;
};

export type AppliedCoupon = Pick<Coupon, 'id' | 'code' | 'discountPercentage' | 'category'>;

export type PricedOrder = {
  readonly currency: Currency;
  readonly deliveryCountry: DeliveryCountry;
  readonly vatRateBp: number;
  readonly lines: readonly PricedLine[];
  readonly subtotalMinor: Minor;
  readonly discountMinor: Minor;
  readonly vatMinor: Minor;
  readonly totalMinor: Minor;
  readonly coupon: AppliedCoupon | null;
};

export type PricingCustomer = {
  readonly id: CustomerId;
  readonly deliveryCountry: DeliveryCountry;
  readonly orderCurrency: Currency;
};

export type PriceOrderInput = {
  readonly customer: PricingCustomer;
  readonly products: readonly Product[];
  readonly items: readonly OrderItemInput[];
  /** The code the customer entered (if any) and the matching coupon row (null if none). */
  readonly couponCode?: string | undefined;
  readonly coupon?: Coupon | null | undefined;
};

/** Duplicate product ids are merged by summing quantities [R-ORD-1]. Order of first appearance kept. */
export const mergeItems = (items: readonly OrderItemInput[]): readonly OrderItemInput[] =>
  items.reduce<readonly OrderItemInput[]>(
    (acc, item) =>
      acc.some((i) => i.productId === item.productId)
        ? acc.map((i) =>
            i.productId === item.productId ? { ...i, quantity: i.quantity + item.quantity } : i,
          )
        : [...acc, item],
    [],
  );

const validateItems = (
  items: readonly OrderItemInput[],
): Result<readonly OrderItemInput[], DomainError> => {
  const merged = mergeItems(items);
  if (merged.length === 0) {
    return err({
      code: 'INVALID_ORDER_ITEMS',
      details: { reason: 'An order needs at least one item' },
    });
  }
  if (merged.length > ORDER_LIMITS.maxLines) {
    return err({
      code: 'INVALID_ORDER_ITEMS',
      details: { reason: `At most ${ORDER_LIMITS.maxLines} different products per order` },
    });
  }
  const badQuantity = merged.find(
    (i) =>
      !Number.isInteger(i.quantity) ||
      i.quantity < ORDER_LIMITS.minQuantity ||
      i.quantity > ORDER_LIMITS.maxQuantity,
  );
  if (badQuantity !== undefined) {
    return err({
      code: 'INVALID_ORDER_ITEMS',
      details: {
        reason: `Quantity must be ${ORDER_LIMITS.minQuantity}–${ORDER_LIMITS.maxQuantity} per product`,
      },
    });
  }
  return ok(merged);
};

type ResolvedItem = {
  readonly product: Product;
  readonly unitPriceMinor: Minor;
  readonly quantity: number;
};

const resolveProducts = (
  items: readonly OrderItemInput[],
  products: readonly Product[],
  currency: Currency,
): Result<readonly ResolvedItem[], DomainError> => {
  const byId = new Map(products.map((p) => [p.id, p]));
  const missing = items.filter((i) => !byId.has(i.productId)).map((i) => i.productId);
  if (missing.length > 0)
    return err({ code: 'PRODUCT_NOT_FOUND', details: { productIds: missing } });

  const resolved = items.flatMap((i) => {
    const product = byId.get(i.productId);
    return product === undefined
      ? []
      : [{ product, unitPriceMinor: priceFor(product, currency), quantity: i.quantity }];
  });
  const unpriced = resolved.filter((r) => r.unitPriceMinor === null).map((r) => r.product.id);
  if (unpriced.length > 0) {
    return err({
      code: 'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
      details: { productIds: unpriced, currency },
    });
  }
  return ok(
    resolved.flatMap((r) =>
      r.unitPriceMinor === null
        ? []
        : [{ product: r.product, unitPriceMinor: r.unitPriceMinor, quantity: r.quantity }],
    ),
  );
};

/** Per-line maths [R-CALC-2]: discount before VAT, each step rounded half-up. */
export const priceLine = (
  item: ResolvedItem,
  coupon: AppliedCoupon | null,
  vatBp: number,
): PricedLine => {
  const netMinor = item.unitPriceMinor * item.quantity;
  const couponApplied = coupon !== null && appliesToCategory(coupon, item.product.category);
  const discountMinor = couponApplied ? percentOf(netMinor, coupon.discountPercentage) : 0;
  const taxable = netMinor - discountMinor;
  const vatMinor = basisPointsOf(taxable, vatBp);
  return {
    productId: item.product.id,
    name: item.product.name,
    category: item.product.category,
    unitPriceMinor: item.unitPriceMinor,
    quantity: item.quantity,
    netMinor,
    discountMinor,
    vatMinor,
    totalMinor: taxable + vatMinor,
    couponApplied,
  };
};

const assemble = (
  customer: PricingCustomer,
  resolved: readonly ResolvedItem[],
  coupon: AppliedCoupon | null,
): PricedOrder => {
  const vatBp = vatRateBp(customer.deliveryCountry);
  const lines = resolved.map((r) => priceLine(r, coupon, vatBp));
  return {
    currency: customer.orderCurrency,
    deliveryCountry: customer.deliveryCountry,
    vatRateBp: vatBp,
    lines,
    subtotalMinor: sumMinor(lines.map((l) => l.netMinor)),
    discountMinor: sumMinor(lines.map((l) => l.discountMinor)),
    vatMinor: sumMinor(lines.map((l) => l.vatMinor)),
    totalMinor: sumMinor(lines.map((l) => l.totalMinor)),
    coupon,
  };
};

const toApplied = (c: Coupon): AppliedCoupon => ({
  id: c.id,
  code: c.code,
  discountPercentage: c.discountPercentage,
  category: c.category,
});

const hasCouponCode = (code: string | undefined): code is string =>
  code !== undefined && code.trim() !== '';

type Prepared = {
  readonly resolved: readonly ResolvedItem[];
  readonly couponResult: Result<Coupon, CouponRejection> | null;
};

const prepare = (input: PriceOrderInput): Result<Prepared, DomainError> => {
  const items = validateItems(input.items);
  if (!items.ok) return items;
  const resolved = resolveProducts(items.value, input.products, input.customer.orderCurrency);
  if (!resolved.ok) return resolved;
  const couponResult = hasCouponCode(input.couponCode)
    ? evaluateCoupon({
        requestedCode: input.couponCode,
        coupon: input.coupon ?? null,
        customerId: input.customer.id,
        lineCategories: resolved.value.map((r) => r.product.category),
      })
    : null;
  return ok({ resolved: resolved.value, couponResult });
};

/**
 * Strict pricing for order creation: any coupon problem is an error [R-CPN-2].
 * Stock is NOT checked here — it's reserved atomically in SQL [R-STOCK-2].
 */
export const priceOrder = (input: PriceOrderInput): Result<PricedOrder, DomainError> => {
  const prepared = prepare(input);
  if (!prepared.ok) return prepared;
  const { resolved, couponResult } = prepared.value;
  if (couponResult !== null && !couponResult.ok) return couponResult;
  const coupon = couponResult === null ? null : toApplied(couponResult.value);
  return ok(assemble(input.customer, resolved, coupon));
};

export type QuoteCoupon =
  | null
  | ({ readonly status: 'applied' } & Omit<AppliedCoupon, 'id'>)
  | {
      readonly status: 'rejected';
      readonly code: string;
      readonly reason: CouponRejection['code'];
    };

export type Quote = Omit<PricedOrder, 'coupon'> & { readonly coupon: QuoteCoupon };

/**
 * Lenient pricing for the checkout preview: a rejected coupon is reported with its
 * reason and the order is priced without it, so the user sees why and what it costs.
 */
export const quoteOrder = (input: PriceOrderInput): Result<Quote, DomainError> => {
  const prepared = prepare(input);
  if (!prepared.ok) return prepared;
  const { resolved, couponResult } = prepared.value;

  if (couponResult === null)
    return ok({ ...assemble(input.customer, resolved, null), coupon: null });
  if (!couponResult.ok) {
    return ok({
      ...assemble(input.customer, resolved, null),
      coupon: {
        status: 'rejected',
        code: couponResult.error.details.couponCode,
        reason: couponResult.error.code,
      },
    });
  }
  const applied = toApplied(couponResult.value);
  const priced = assemble(input.customer, resolved, applied);
  return ok({
    ...priced,
    coupon: {
      status: 'applied',
      code: applied.code,
      discountPercentage: applied.discountPercentage,
      category: applied.category,
    },
  });
};

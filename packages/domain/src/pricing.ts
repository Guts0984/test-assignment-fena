// The only place order totals are computed [CLAUDE.md invariant]. Used by the API
// (quote + create) and by the web checkout preview.
import { priceFor, type Product } from './catalog.js';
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
export const mergeItems = (items: readonly OrderItemInput[]): readonly OrderItemInput[] => {
  const quantities = items.reduce(
    (acc, { productId, quantity }) =>
      new Map(acc).set(productId, (acc.get(productId) ?? 0) + quantity),
    new Map<ProductId, number>(),
  );
  return Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
};

const invalidItems = (reason: string): Result<never, DomainError> =>
  err({ code: 'INVALID_ORDER_ITEMS', details: { reason } });

const validateItems = (
  items: readonly OrderItemInput[],
): Result<readonly OrderItemInput[], DomainError> => {
  const { maxLines, minQuantity, maxQuantity } = ORDER_LIMITS;
  const merged = mergeItems(items);
  if (merged.length === 0) return invalidItems('An order needs at least one item');
  if (merged.length > maxLines) {
    return invalidItems(`At most ${maxLines} different products per order`);
  }
  const quantityOk = ({ quantity }: OrderItemInput) =>
    Number.isInteger(quantity) && quantity >= minQuantity && quantity <= maxQuantity;
  if (!merged.every(quantityOk)) {
    return invalidItems(`Quantity must be ${minQuantity}–${maxQuantity} per product`);
  }
  return ok(merged);
};

type ResolvedItem = {
  readonly product: Product;
  readonly unitPriceMinor: Minor;
  readonly quantity: number;
};

/** Every item's product, priced in `currency`; unknown or unpriced products are errors. */
const resolveProducts = (
  items: readonly OrderItemInput[],
  products: readonly Product[],
  currency: Currency,
): Result<readonly ResolvedItem[], DomainError> => {
  const byId = new Map(products.map((p) => [p.id, p]));
  const missing = items.filter((i) => !byId.has(i.productId)).map((i) => i.productId);
  if (missing.length > 0) {
    return err({ code: 'PRODUCT_NOT_FOUND', details: { productIds: missing } });
  }
  const priceOf = (id: ProductId): Minor | null => {
    const product = byId.get(id);
    return product === undefined ? null : priceFor(product, currency);
  };
  const unpriced = items.map((i) => i.productId).filter((id) => priceOf(id) === null);
  if (unpriced.length > 0) {
    return err({
      code: 'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
      details: { productIds: unpriced, currency },
    });
  }
  return ok(
    items.flatMap(({ productId, quantity }) => {
      const product = byId.get(productId);
      const unitPriceMinor = priceOf(productId);
      return product === undefined || unitPriceMinor === null
        ? []
        : [{ product, unitPriceMinor, quantity }];
    }),
  );
};

/** Per-line maths [R-CALC-2]: discount before VAT, each step rounded half-up. */
const priceLine = (item: ResolvedItem, coupon: AppliedCoupon | null, vatBp: number): PricedLine => {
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

const toApplied = ({ id, code, discountPercentage, category }: Coupon): AppliedCoupon => ({
  id,
  code,
  discountPercentage,
  category,
});

type Prepared = {
  readonly resolved: readonly ResolvedItem[];
  /** null when no coupon code was entered. */
  readonly couponResult: Result<Coupon, CouponRejection> | null;
};

const prepare = (input: PriceOrderInput): Result<Prepared, DomainError> => {
  const items = validateItems(input.items);
  if (!items.ok) return items;
  const resolved = resolveProducts(items.value, input.products, input.customer.orderCurrency);
  if (!resolved.ok) return resolved;
  const code = input.couponCode?.trim() ?? '';
  const couponResult =
    code === ''
      ? null
      : evaluateCoupon({
          requestedCode: code,
          coupon: input.coupon ?? null,
          customerId: input.customer.id,
          lineCategories: resolved.value.map((r) => r.product.category),
        });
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

type QuoteCoupon =
  | null
  | ({ readonly status: 'applied' } & Omit<AppliedCoupon, 'id'>)
  | {
      readonly status: 'rejected';
      readonly code: string;
      readonly reason: CouponRejection['code'];
    };

export type PricedQuote = Omit<PricedOrder, 'coupon'> & { readonly coupon: QuoteCoupon };

/**
 * Lenient pricing for the checkout preview: a rejected coupon is reported with its
 * reason and the order is priced without it, so the user sees why and what it costs.
 */
export const quoteOrder = (input: PriceOrderInput): Result<PricedQuote, DomainError> => {
  const prepared = prepare(input);
  if (!prepared.ok) return prepared;
  const { resolved, couponResult } = prepared.value;

  if (couponResult === null) {
    return ok({ ...assemble(input.customer, resolved, null), coupon: null });
  }
  if (!couponResult.ok) {
    const { code, details } = couponResult.error;
    return ok({
      ...assemble(input.customer, resolved, null),
      coupon: { status: 'rejected', code: details.couponCode, reason: code },
    });
  }
  const applied = toApplied(couponResult.value);
  const { id: _id, ...shown } = applied;
  return ok({
    ...assemble(input.customer, resolved, applied),
    coupon: { status: 'applied', ...shown },
  });
};

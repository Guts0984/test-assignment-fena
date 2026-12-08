import { CURRENCIES, DELIVERY_COUNTRIES, ORDER_STATUSES, PAYMENT_STATUSES } from '@fena/domain';
import { z } from 'zod';
import { productCategorySchema, productIdSchema } from './catalog.js';
import { pageSchema, paginationQuerySchema } from './pagination.js';
import { inputText } from './text.js';

// ── requests ────────────────────────────────────────────────────────────────

/**
 * Quantity range and line count are business rules checked by the domain after
 * merging duplicates (INVALID_ORDER_ITEMS, A18); the schema only bounds the payload.
 */
export const orderItemInputSchema = z.object({
  productId: productIdSchema,
  quantity: z.number().int().min(-1000).max(1000),
});

export const couponCodeSchema = inputText().trim().max(40);

export const quoteRequestSchema = z.object({
  items: z.array(orderItemInputSchema).max(100),
  couponCode: couponCodeSchema.optional(),
});
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

export const createOrderRequestSchema = quoteRequestSchema.extend({
  email: z.string().trim().pipe(z.email().max(254)),
});
export type CreateOrderRequest = z.infer<typeof createOrderRequestSchema>;

/** Orders list tabs (docs/client.md): each maps to a set of payment statuses. */
export const ORDER_LIST_FILTERS = ['awaiting_payment', 'paid', 'refunds', 'expired'] as const;
export type OrderListFilter = (typeof ORDER_LIST_FILTERS)[number];

export const listOrdersQuerySchema = paginationQuerySchema.extend({
  status: z.enum(ORDER_LIST_FILTERS).optional(),
});
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;

export const orderIdSchema = z.uuid();
export const idempotencyKeySchema = z.uuid();

// ── responses ───────────────────────────────────────────────────────────────

const minor = z.number().int().nonnegative();
const isoDate = z.iso.datetime({ offset: true });

export const quoteLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  category: productCategorySchema,
  unitPriceMinor: minor,
  quantity: z.number().int().min(1).max(20),
  netMinor: minor,
  discountMinor: minor,
  vatMinor: minor,
  totalMinor: minor,
  couponApplied: z.boolean(),
});
export type QuoteLine = z.infer<typeof quoteLineSchema>;

export const COUPON_REJECTION_REASONS = [
  'COUPON_NOT_FOUND',
  'COUPON_EXPIRED',
  'COUPON_ALREADY_USED',
  'COUPON_NOT_APPLICABLE',
] as const;

export const appliedCouponSchema = z.object({
  code: z.string(),
  discountPercentage: z.number().int(),
  category: productCategorySchema,
});

const totals = {
  currency: z.enum(CURRENCIES),
  deliveryCountry: z.enum(DELIVERY_COUNTRIES),
  vatRateBp: z.number().int().nonnegative(),
  lines: z.array(quoteLineSchema),
  subtotalMinor: minor,
  discountMinor: minor,
  vatMinor: minor,
  totalMinor: minor,
};

export const stockWarningSchema = z.object({
  code: z.literal('INSUFFICIENT_STOCK'),
  productId: z.string(),
  requested: z.number().int(),
  available: z.number().int().nonnegative(),
});

export type StockWarning = z.infer<typeof stockWarningSchema>;

export const quoteSchema = z.object({
  ...totals,
  coupon: z
    .discriminatedUnion('status', [
      appliedCouponSchema.extend({ status: z.literal('applied') }),
      z.object({
        status: z.literal('rejected'),
        code: z.string(),
        reason: z.enum(COUPON_REJECTION_REASONS),
      }),
    ])
    .nullable(),
  warnings: z.array(stockWarningSchema),
});
export type Quote = z.infer<typeof quoteSchema>;

export const orderSummarySchema = z.object({
  id: z.uuid(),
  number: z.string().regex(/^FN-\d{6,}$/),
  orderStatus: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  currency: z.enum(CURRENCIES),
  totalMinor: minor,
  itemCount: z.number().int().nonnegative(),
  createdAt: isoDate,
  expiresAt: isoDate,
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export const orderListResponseSchema = pageSchema(orderSummarySchema).extend({
  serverTime: isoDate,
});
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;

export const PAYMENT_FAILURE_REASONS = [
  'card_declined',
  'insufficient_funds',
  'authentication_failed',
] as const;
export const EMAIL_STATUSES = ['queued', 'sending', 'retrying', 'sent', 'failed'] as const;

export const orderDetailSchema = orderSummarySchema.extend({
  ...totals,
  email: z.string(),
  coupon: appliedCouponSchema.nullable(),
  paidAt: isoDate.nullable(),
  expiredAt: isoDate.nullable(),
  refundedAt: isoDate.nullable(),
  /** Computed by the domain; the UI trusts it, the API enforces it. */
  actions: z.object({ canPay: z.boolean(), canRefund: z.boolean() }),
  paymentAttempts: z.array(
    z.object({
      id: z.uuid(),
      outcome: z.enum(['success', 'failure']),
      failureReason: z.enum(PAYMENT_FAILURE_REASONS).nullable(),
      createdAt: isoDate,
    }),
  ),
  /** Confirmation email state (docs/api.md calls it `email`; renamed — `email` is the address, A21). */
  emailNotification: z
    .object({
      status: z.enum(EMAIL_STATUSES),
      attempts: z.number().int().nonnegative(),
      lastError: z.string().nullable(),
    })
    .nullable(),
  timeline: z.array(
    z.object({
      id: z.uuid(),
      type: z.string(),
      createdAt: isoDate,
      data: z.record(z.string(), z.unknown()),
    }),
  ),
  serverTime: isoDate,
});
export type OrderDetail = z.infer<typeof orderDetailSchema>;

/** Simulated payment [R-PAY-1]: the customer picks the outcome. */
export const payRequestSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('success') }),
  z.object({
    outcome: z.literal('failure'),
    failureReason: z.enum(PAYMENT_FAILURE_REASONS).default('card_declined'),
  }),
]);
export type PayRequest = z.infer<typeof payRequestSchema>;

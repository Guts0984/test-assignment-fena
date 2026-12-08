import type { OrderDetail, OrderSummary, Quote, QuoteLine } from '@fena/contracts';
import {
  appliesToCategory,
  availableActions,
  formatOrderNumber,
  type Quote as DomainQuote,
  type StockShortfall,
} from '@fena/domain';
import type { OrderBundle, OrderItemRow, OrderRow, OrderSummaryRow } from './orders.repository.js';

const iso = (d: Date): string => d.toISOString();
const isoOrNull = (d: Date | null): string | null => (d === null ? null : d.toISOString());

export const toQuoteView = (quote: DomainQuote, shortfalls: readonly StockShortfall[]): Quote => ({
  currency: quote.currency,
  deliveryCountry: quote.deliveryCountry,
  vatRateBp: quote.vatRateBp,
  lines: quote.lines.map((l) => ({ ...l, productId: l.productId })),
  subtotalMinor: quote.subtotalMinor,
  discountMinor: quote.discountMinor,
  vatMinor: quote.vatMinor,
  totalMinor: quote.totalMinor,
  coupon: quote.coupon,
  warnings: shortfalls.map((s) => ({ code: 'INSUFFICIENT_STOCK', ...s })),
});

const summaryOf = (order: OrderRow, itemCount: number): OrderSummary => ({
  id: order.id,
  number: formatOrderNumber(order.number),
  orderStatus: order.orderStatus,
  paymentStatus: order.paymentStatus,
  currency: order.currency,
  totalMinor: order.totalMinor,
  itemCount,
  createdAt: iso(order.createdAt),
  expiresAt: iso(order.expiresAt),
});

export const toOrderSummary = (row: OrderSummaryRow): OrderSummary => summaryOf(row, row.itemCount);

const toLine = (order: OrderRow, item: OrderItemRow): QuoteLine => ({
  productId: item.productId,
  name: item.productName,
  category: item.productCategory,
  unitPriceMinor: item.unitPriceMinor,
  quantity: item.quantity,
  netMinor: item.netMinor,
  discountMinor: item.discountMinor,
  vatMinor: item.vatMinor,
  totalMinor: item.totalMinor,
  couponApplied:
    order.couponCode !== null &&
    appliesToCategory({ category: order.couponCategory }, item.productCategory),
});

export const toOrderDetail = (
  { order, items, attempts, email, events }: OrderBundle,
  now: Date,
): OrderDetail => ({
  ...summaryOf(
    order,
    items.reduce((n, i) => n + i.quantity, 0),
  ),
  email: order.email,
  deliveryCountry: order.deliveryCountry,
  vatRateBp: order.vatRateBp,
  lines: items.map((item) => toLine(order, item)),
  subtotalMinor: order.subtotalMinor,
  discountMinor: order.discountMinor,
  vatMinor: order.vatMinor,
  coupon:
    order.couponCode === null || order.couponPercentage === null
      ? null
      : {
          code: order.couponCode,
          discountPercentage: order.couponPercentage,
          category: order.couponCategory,
        },
  paidAt: isoOrNull(order.paidAt),
  expiredAt: isoOrNull(order.expiredAt),
  refundedAt: isoOrNull(order.refundedAt),
  actions: availableActions(order, now),
  paymentAttempts: attempts.map((a) => ({
    id: a.id,
    outcome: a.outcome,
    failureReason: a.failureReason,
    createdAt: iso(a.createdAt),
  })),
  emailNotification:
    email === null
      ? null
      : { status: email.status, attempts: email.attempts, lastError: email.lastError },
  timeline: events.map((e) => ({
    id: e.id,
    type: e.type,
    createdAt: iso(e.createdAt),
    data: e.data,
  })),
  serverTime: iso(now),
});

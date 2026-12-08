// Order/payment status machine [business-rules §8]. Every status change in the
// API/worker goes through `transition()` and is persisted with a conditional UPDATE.
import type { DomainError } from './errors.js';
import { err, ok, type Result } from './result.js';

export const ORDER_STATUSES = ['pending', 'confirmed', 'cancelled', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'awaiting_payment',
  'failed',
  'paid',
  'expired',
  'refund_pending',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ORDER_EVENTS = [
  'payment_failed',
  'payment_succeeded',
  'expired',
  'refund_requested',
  'refund_completed',
  'refund_failed',
] as const;
export type OrderEvent = (typeof ORDER_EVENTS)[number];

export type OrderState = {
  readonly orderStatus: OrderStatus;
  readonly paymentStatus: PaymentStatus;
};

export const INITIAL_STATE: OrderState = {
  orderStatus: 'pending',
  paymentStatus: 'awaiting_payment',
};

type Rule = { readonly from: readonly OrderState[]; readonly to: OrderState };

const UNPAID: readonly OrderState[] = [
  { orderStatus: 'pending', paymentStatus: 'awaiting_payment' },
  { orderStatus: 'pending', paymentStatus: 'failed' },
];

/** The complete allow-list. Anything not listed is rejected. */
export const TRANSITIONS: Readonly<Record<OrderEvent, Rule>> = {
  payment_failed: { from: UNPAID, to: { orderStatus: 'pending', paymentStatus: 'failed' } },
  payment_succeeded: { from: UNPAID, to: { orderStatus: 'confirmed', paymentStatus: 'paid' } },
  expired: { from: UNPAID, to: { orderStatus: 'cancelled', paymentStatus: 'expired' } },
  refund_requested: {
    from: [{ orderStatus: 'confirmed', paymentStatus: 'paid' }],
    to: { orderStatus: 'confirmed', paymentStatus: 'refund_pending' },
  },
  refund_completed: {
    from: [{ orderStatus: 'confirmed', paymentStatus: 'refund_pending' }],
    to: { orderStatus: 'refunded', paymentStatus: 'refunded' },
  },
  refund_failed: {
    from: [{ orderStatus: 'confirmed', paymentStatus: 'refund_pending' }],
    to: { orderStatus: 'confirmed', paymentStatus: 'paid' },
  },
};

const sameState = (a: OrderState, b: OrderState): boolean =>
  a.orderStatus === b.orderStatus && a.paymentStatus === b.paymentStatus;

const rejection = (state: OrderState, event: OrderEvent): DomainError => {
  switch (event) {
    case 'payment_failed':
    case 'payment_succeeded':
      return { code: 'ORDER_NOT_PAYABLE', details: { paymentStatus: state.paymentStatus } };
    case 'refund_requested':
      return { code: 'ORDER_NOT_REFUNDABLE', details: { paymentStatus: state.paymentStatus } };
    case 'expired':
    case 'refund_completed':
    case 'refund_failed':
      return { code: 'INVALID_TRANSITION', details: { event, ...state } };
  }
};

/** Pure transition: the new state, or why the event isn't allowed from here. */
export const transition = (
  state: OrderState,
  event: OrderEvent,
): Result<OrderState, DomainError> => {
  const rule = TRANSITIONS[event];
  return rule.from.some((from) => sameState(from, state))
    ? ok(rule.to)
    : err(rejection(state, event));
};

/** The `from` statuses of an event — used to build conditional UPDATE … WHERE clauses. */
export const allowedFrom = (event: OrderEvent): readonly OrderState[] => TRANSITIONS[event].from;

/** Payment deadline [R-EXP-1]: `createdAt + PAYMENT_TTL_SECONDS`. */
export const expiresAtFor = (createdAt: Date, ttlSeconds: number): Date =>
  new Date(createdAt.getTime() + ttlSeconds * 1000);

/** Unpaid orders expire at `expiresAt`; inclusive so a payment at that instant loses [R-EXP-1]. */
export const isExpired = (expiresAt: Date, now: Date): boolean =>
  now.getTime() >= expiresAt.getTime();

export type PayableOrder = OrderState & { readonly expiresAt: Date };

/** Payable iff the status allows it and the deadline hasn't passed [R-PAY-2]. */
export const checkPayable = (order: PayableOrder, now: Date): Result<OrderState, DomainError> => {
  const next = transition(order, 'payment_succeeded');
  if (!next.ok) return next;
  if (isExpired(order.expiresAt, now)) {
    return err({ code: 'ORDER_EXPIRED', details: { expiresAt: order.expiresAt.toISOString() } });
  }
  return next;
};

export const canPay = (order: PayableOrder, now: Date): boolean => checkPayable(order, now).ok;

/** Full refunds only, only for paid orders, no time window [R-REF-1, A10]. */
export const canRefund = (order: OrderState): boolean => transition(order, 'refund_requested').ok;

/** What the UI may offer; the API recomputes and enforces it. */
export const availableActions = (
  order: PayableOrder,
  now: Date,
): { readonly canPay: boolean; readonly canRefund: boolean } => ({
  canPay: canPay(order, now),
  canRefund: canRefund(order),
});

/** Seconds left to pay (never negative), from server time — clock-skew safe [R-EXP-4]. */
export const secondsUntilExpiry = (expiresAt: Date, now: Date): number =>
  Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000));

export const formatOrderNumber = (n: number): string => `FN-${String(n).padStart(6, '0')}`;

import { describe, expect, it } from 'vitest';
import {
  availableActions,
  canRefund,
  checkPayable,
  formatOrderNumber,
  isExpired,
  ORDER_EVENTS,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  secondsUntilExpiry,
  transition,
  type OrderEvent,
  type OrderState,
  expiresAtFor,
} from './order-state.js';

const s = (
  orderStatus: OrderState['orderStatus'],
  paymentStatus: OrderState['paymentStatus'],
): OrderState => ({ orderStatus, paymentStatus });

/** business-rules §8, written out independently of the implementation's table. */
const ALLOWED: ReadonlyArray<readonly [OrderState, OrderEvent, OrderState]> = [
  [s('pending', 'awaiting_payment'), 'payment_failed', s('pending', 'failed')],
  [s('pending', 'failed'), 'payment_failed', s('pending', 'failed')],
  [s('pending', 'awaiting_payment'), 'payment_succeeded', s('confirmed', 'paid')],
  [s('pending', 'failed'), 'payment_succeeded', s('confirmed', 'paid')],
  [s('pending', 'awaiting_payment'), 'expired', s('cancelled', 'expired')],
  [s('pending', 'failed'), 'expired', s('cancelled', 'expired')],
  [s('confirmed', 'paid'), 'refund_requested', s('confirmed', 'refund_pending')],
  [s('confirmed', 'refund_pending'), 'refund_completed', s('refunded', 'refunded')],
  [s('confirmed', 'refund_pending'), 'refund_failed', s('confirmed', 'paid')],
];

const key = (state: OrderState, event: OrderEvent) =>
  `${state.orderStatus}/${state.paymentStatus}/${event}`;
const allowedKeys = new Set(ALLOWED.map(([from, event]) => key(from, event)));

const ALL_STATES = ORDER_STATUSES.flatMap((o) => PAYMENT_STATUSES.map((p) => s(o, p)));
const REJECTED = ALL_STATES.flatMap((state) =>
  ORDER_EVENTS.filter((event) => !allowedKeys.has(key(state, event))).map((event) => ({
    state,
    event,
  })),
);

describe('transition — allowed [business-rules §8]', () => {
  it.each(ALLOWED.map(([from, event, to]) => ({ from, event, to })))(
    '$from.orderStatus/$from.paymentStatus --$event--> $to.orderStatus/$to.paymentStatus',
    ({ from, event, to }) => {
      expect(transition(from, event)).toEqual({ ok: true, value: to });
    },
  );
});

describe('transition — every other (state, event) pair is rejected', () => {
  it('covers the whole cartesian product', () => {
    expect(REJECTED.length + ALLOWED.length).toBe(ALL_STATES.length * ORDER_EVENTS.length);
  });

  it.each(REJECTED)(
    'rejects $event from $state.orderStatus/$state.paymentStatus',
    ({ state, event }) => {
      expect(transition(state, event).ok).toBe(false);
    },
  );

  it.each([
    {
      state: s('confirmed', 'paid'),
      event: 'payment_succeeded' as const,
      code: 'ORDER_NOT_PAYABLE',
    },
    {
      state: s('cancelled', 'expired'),
      event: 'payment_failed' as const,
      code: 'ORDER_NOT_PAYABLE',
    },
    {
      state: s('pending', 'awaiting_payment'),
      event: 'refund_requested' as const,
      code: 'ORDER_NOT_REFUNDABLE',
    },
    {
      state: s('confirmed', 'refund_pending'),
      event: 'refund_requested' as const,
      code: 'ORDER_NOT_REFUNDABLE',
    },
    { state: s('confirmed', 'paid'), event: 'expired' as const, code: 'INVALID_TRANSITION' },
  ])('maps $event from $state.paymentStatus to $code', ({ state, event, code }) => {
    const r = transition(state, event);
    expect(!r.ok && r.error.code).toBe(code);
  });
});

describe('payment deadline [R-PAY-2, R-EXP-1]', () => {
  const expiresAt = new Date('2026-12-08T10:10:00Z');
  const before = new Date('2026-12-08T10:09:59.999Z');

  it('is payable before expiresAt', () => {
    expect(checkPayable({ ...s('pending', 'failed'), expiresAt }, before).ok).toBe(true);
  });

  it('is ORDER_EXPIRED at or after expiresAt even if no expiry job ran', () => {
    const r = checkPayable({ ...s('pending', 'awaiting_payment'), expiresAt }, expiresAt);
    expect(!r.ok && r.error.code).toBe('ORDER_EXPIRED');
  });

  it('reports ORDER_NOT_PAYABLE (not EXPIRED) for an already paid order past its deadline', () => {
    const r = checkPayable({ ...s('confirmed', 'paid'), expiresAt }, new Date('2030-01-01'));
    expect(!r.ok && r.error.code).toBe('ORDER_NOT_PAYABLE');
  });

  it('isExpired is inclusive of the deadline', () => {
    expect(isExpired(expiresAt, before)).toBe(false);
    expect(isExpired(expiresAt, expiresAt)).toBe(true);
  });

  it('counts seconds left from server time, never negative [R-EXP-4]', () => {
    expect(secondsUntilExpiry(expiresAt, new Date('2026-12-08T10:00:00Z'))).toBe(600);
    expect(secondsUntilExpiry(expiresAt, new Date('2026-12-08T10:09:59.200Z'))).toBe(1);
    expect(secondsUntilExpiry(expiresAt, new Date('2026-12-08T11:00:00Z'))).toBe(0);
  });
});

describe('availableActions (UI action matrix)', () => {
  const expiresAt = new Date('2026-12-08T10:10:00Z');
  const now = new Date('2026-12-08T10:00:00Z');

  it.each([
    { state: s('pending', 'awaiting_payment'), canPay: true, canRefund: false },
    { state: s('pending', 'failed'), canPay: true, canRefund: false },
    { state: s('confirmed', 'paid'), canPay: false, canRefund: true },
    { state: s('confirmed', 'refund_pending'), canPay: false, canRefund: false },
    { state: s('refunded', 'refunded'), canPay: false, canRefund: false },
    { state: s('cancelled', 'expired'), canPay: false, canRefund: false },
  ])(
    '$state.paymentStatus → pay $canPay, refund $canRefund',
    ({ state, canPay, canRefund: refund }) => {
      expect(availableActions({ ...state, expiresAt }, now)).toEqual({ canPay, canRefund: refund });
    },
  );

  it('cannot pay an unpaid order once its deadline passed', () => {
    expect(
      availableActions({ ...s('pending', 'awaiting_payment'), expiresAt }, expiresAt).canPay,
    ).toBe(false);
  });

  it('refund has no time window [R-REF-3]', () => {
    expect(canRefund(s('confirmed', 'paid'))).toBe(true);
  });
});

describe('formatOrderNumber [R-ORD-2]', () => {
  it.each([
    { n: 123, expected: 'FN-000123' },
    { n: 1, expected: 'FN-000001' },
    { n: 1234567, expected: 'FN-1234567' },
  ])('$n → $expected', ({ n, expected }) => {
    expect(formatOrderNumber(n)).toBe(expected);
  });
});

describe('expiresAtFor [R-EXP-1]', () => {
  it('adds the payment TTL to the creation time', () => {
    expect(expiresAtFor(new Date('2026-01-01T10:00:00Z'), 600).toISOString()).toBe(
      '2026-01-01T10:10:00.000Z',
    );
  });
});

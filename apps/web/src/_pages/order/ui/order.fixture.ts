import type { OrderDetail } from '@fena/api-schema';

const now = '2026-12-08T10:00:00.000Z';

/** An unpaid one-line GB order; override only what a test cares about. */
export const anOrder = (over: Partial<OrderDetail> = {}): OrderDetail => ({
  id: '0190f0c2-7a3c-7b8e-9f00-1234567890ab',
  number: 'FN-000123',
  orderStatus: 'pending',
  paymentStatus: 'awaiting_payment',
  currency: 'GBP',
  deliveryCountry: 'GB',
  vatRateBp: 2000,
  totalMinor: 12000,
  subtotalMinor: 10000,
  discountMinor: 0,
  vatMinor: 2000,
  itemCount: 1,
  lines: [
    {
      productId: 'prd_desk',
      name: 'Standing Desk',
      category: 'furniture',
      unitPriceMinor: 10000,
      quantity: 1,
      netMinor: 10000,
      discountMinor: 0,
      vatMinor: 2000,
      totalMinor: 12000,
      couponApplied: false,
    },
  ],
  email: 'alice@example.com',
  coupon: null,
  createdAt: now,
  expiresAt: '2026-12-08T10:10:00.000Z',
  paidAt: null,
  expiredAt: null,
  refundedAt: null,
  actions: { canPay: true, canRefund: false },
  paymentAttempts: [],
  emailNotification: null,
  timeline: [{ id: 'e1', type: 'created', createdAt: now, data: { totalMinor: 12000 } }],
  serverTime: now,
  ...over,
});

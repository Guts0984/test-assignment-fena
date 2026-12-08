import type { OrderListFilter } from '@fena/contracts';
import type { OrderStatus, PaymentStatus } from '@fena/domain';
import type { BadgeTone } from '@/shared/components/tone-badge';

export type StatusIcon = 'clock' | 'x' | 'check' | 'timer-off' | 'spinner' | 'rotate' | 'circle';

export type StatusMeta = {
  readonly label: string;
  readonly tone: BadgeTone;
  readonly icon: StatusIcon;
};

/** One palette everywhere (docs/client.md §3); meaning = icon + text, never colour alone. */
export const PAYMENT_STATUS_META: Readonly<Record<PaymentStatus, StatusMeta>> = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'warning', icon: 'clock' },
  failed: { label: 'Payment failed — retry', tone: 'destructive', icon: 'x' },
  paid: { label: 'Paid', tone: 'success', icon: 'check' },
  expired: { label: 'Expired', tone: 'muted', icon: 'timer-off' },
  refund_pending: { label: 'Refund pending', tone: 'info', icon: 'spinner' },
  refunded: { label: 'Refunded', tone: 'info', icon: 'rotate' },
};

export const ORDER_STATUS_META: Readonly<Record<OrderStatus, StatusMeta>> = {
  pending: { label: 'Pending', tone: 'warning', icon: 'circle' },
  confirmed: { label: 'Confirmed', tone: 'success', icon: 'check' },
  cancelled: { label: 'Cancelled', tone: 'muted', icon: 'x' },
  refunded: { label: 'Refunded', tone: 'info', icon: 'rotate' },
};

/** Payment is still possible (the countdown is meaningful). */
export const isUnpaid = (status: PaymentStatus): boolean =>
  status === 'awaiting_payment' || status === 'failed';

export const ORDER_TABS: readonly {
  readonly value: OrderListFilter | 'all';
  readonly label: string;
}[] = [
  { value: 'all', label: 'All' },
  { value: 'awaiting_payment', label: 'Awaiting payment' },
  { value: 'paid', label: 'Paid' },
  { value: 'refunds', label: 'Refunds' },
  { value: 'expired', label: 'Expired' },
];

export const EMPTY_TAB_COPY: Readonly<Record<OrderListFilter | 'all', string>> = {
  all: 'You haven’t placed any orders yet.',
  awaiting_payment: 'Nothing waiting for payment.',
  paid: 'No paid orders yet.',
  refunds: 'No refunds.',
  expired: 'No expired orders.',
};

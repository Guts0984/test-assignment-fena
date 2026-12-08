import type { OrderDetail } from '@fena/contracts';
import { type Currency, formatMoney } from '@fena/domain';
import type { BadgeTone } from '@/shared/components/tone-badge';

export type TimelineIcon =
  | 'created'
  | 'payment-failed'
  | 'payment-succeeded'
  | 'confirmed'
  | 'expired'
  | 'email'
  | 'email-failed'
  | 'refund'
  | 'refund-done'
  | 'refund-failed'
  | 'event';

export type TimelineEntry = {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly tone: BadgeTone;
  readonly icon: TimelineIcon;
  readonly at: string;
};

const FAILURE_COPY: Readonly<Record<string, string>> = {
  card_declined: 'Card declined',
  insufficient_funds: 'Insufficient funds',
  authentication_failed: 'Authentication failed',
};

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);

type Event = OrderDetail['timeline'][number];

const describe = (e: Event, currency: Currency): Omit<TimelineEntry, 'id' | 'at'> => {
  switch (e.type) {
    case 'created': {
      const coupon = str(e.data['couponCode']);
      const total = num(e.data['totalMinor']);
      return {
        title: 'Order placed',
        description:
          [
            total === null ? null : formatMoney(total, currency),
            coupon === null ? null : `coupon ${coupon}`,
          ]
            .filter((x) => x !== null)
            .join(' · ') || null,
        tone: 'muted',
        icon: 'created',
      };
    }
    case 'payment_failed': {
      const reason = str(e.data['failureReason']);
      return {
        title: 'Payment failed',
        description: reason === null ? null : (FAILURE_COPY[reason] ?? reason),
        tone: 'destructive',
        icon: 'payment-failed',
      };
    }
    case 'payment_succeeded':
      return {
        title: 'Payment succeeded',
        description: null,
        tone: 'success',
        icon: 'payment-succeeded',
      };
    case 'order_confirmed':
      return { title: 'Order confirmed', description: null, tone: 'success', icon: 'confirmed' };
    case 'expired':
      return {
        title: 'Expired',
        description: 'Not paid in time — items returned to stock',
        tone: 'muted',
        icon: 'expired',
      };
    case 'email_queued':
      return {
        title: 'Confirmation email queued',
        description: null,
        tone: 'muted',
        icon: 'email',
      };
    case 'email_retrying':
      return {
        title: 'Retrying confirmation email',
        description: null,
        tone: 'warning',
        icon: 'email',
      };
    case 'email_sent':
      return {
        title: 'Confirmation email sent',
        description: null,
        tone: 'success',
        icon: 'email',
      };
    case 'email_failed':
      return {
        title: 'Confirmation email failed',
        description: 'We’ll keep it on file for support',
        tone: 'destructive',
        icon: 'email-failed',
      };
    case 'refund_requested': {
      const amount = num(e.data['amountMinor']);
      return {
        title: 'Refund requested',
        description: amount === null ? null : formatMoney(amount, currency),
        tone: 'info',
        icon: 'refund',
      };
    }
    case 'refund_completed':
      return {
        title: 'Refunded',
        description: 'Items returned to stock',
        tone: 'info',
        icon: 'refund-done',
      };
    case 'refund_failed':
      return {
        title: 'Refund failed',
        description: 'The order is paid again — you can request another refund',
        tone: 'destructive',
        icon: 'refund-failed',
      };
    default:
      return {
        title: e.type.replaceAll('_', ' '),
        description: null,
        tone: 'muted',
        icon: 'event',
      };
  }
};

/** Order events → timeline entries, newest first. Unknown event types still render. */
export const timelineOf = (
  order: Pick<OrderDetail, 'timeline' | 'currency'>,
): readonly TimelineEntry[] =>
  order.timeline
    .map((e) => ({ id: e.id, at: e.createdAt, ...describe(e, order.currency) }))
    .toSorted((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

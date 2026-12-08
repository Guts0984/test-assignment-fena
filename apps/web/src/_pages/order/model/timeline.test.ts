import type { OrderDetail } from '@fena/api-schema';
import { describe, expect, it } from 'vitest';
import { timelineOf } from './timeline';

const event = (type: string, createdAt: string, data: Record<string, unknown> = {}) => ({
  id: `${type}-${createdAt}`,
  type,
  createdAt,
  data,
});

describe('timelineOf', () => {
  it('maps events to readable entries, newest first, without dropping unknown types', () => {
    const order: Pick<OrderDetail, 'timeline' | 'currency'> = {
      currency: 'GBP',
      timeline: [
        event('created', '2026-12-08T10:00:00.000Z', { totalMinor: 12000, couponCode: 'FURN20' }),
        event('payment_failed', '2026-12-08T10:01:00.000Z', { failureReason: 'card_declined' }),
        event('payment_succeeded', '2026-12-08T10:02:00.000Z'),
        event('something_new', '2026-12-08T10:03:00.000Z'),
      ],
    };
    const entries = timelineOf(order);
    expect(entries.map((e) => e.title)).toEqual([
      'something new',
      'Payment succeeded',
      'Payment failed',
      'Order placed',
    ]);
    expect(entries[2]).toMatchObject({ description: 'Card declined', tone: 'destructive' });
    expect(entries[3]?.description).toBe('£120.00 · coupon FURN20');
  });
});

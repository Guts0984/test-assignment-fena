import type { OrderDetail } from '@fena/contracts';
import { PAYMENT_STATUSES } from '@fena/domain';
import { describe, expect, it } from 'vitest';
import { countdownTone, localDeadline } from './expiry';
import { isUnpaid, PAYMENT_STATUS_META } from './status-meta';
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

describe('status meta and countdown', () => {
  it('labels every payment status with an icon (never colour alone); only unpaid ones count down', () => {
    for (const s of PAYMENT_STATUSES) {
      expect(PAYMENT_STATUS_META[s].label).not.toBe('');
      expect(PAYMENT_STATUS_META[s].icon).toBeTruthy();
    }
    expect(PAYMENT_STATUSES.filter(isUnpaid)).toEqual(['awaiting_payment', 'failed']);
  });

  it('corrects the deadline for device clock skew and changes tone near the end', () => {
    // Device clock 60 s ahead of the server: the local deadline moves 60 s later.
    const received = Date.parse('2026-12-08T10:01:00.000Z');
    expect(localDeadline('2026-12-08T10:10:00.000Z', '2026-12-08T10:00:00.000Z', received)).toBe(
      Date.parse('2026-12-08T10:11:00.000Z'),
    );
    expect([countdownTone(300), countdownTone(90), countdownTone(10)]).toEqual([
      'normal',
      'warning',
      'critical',
    ]);
  });
});

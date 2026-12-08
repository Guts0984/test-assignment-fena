import { PAYMENT_STATUSES } from '@fena/domain';
import { describe, expect, it } from 'vitest';
import { countdownTone, localDeadline } from './expiry';
import { isUnpaid, PAYMENT_STATUS_META } from './status-meta';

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

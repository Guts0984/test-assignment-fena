import { describe, expect, it } from 'vitest';
import { customerChannel } from './channels.js';
import { expiryJobId, QUEUES } from './queues.js';

describe('platform naming', () => {
  it('derives stable ids and channels', () => {
    expect(expiryJobId('0193')).toBe('expire-0193');
    expect(customerChannel('cus_alice')).toBe('orders:cus_alice');
  });

  it('has unique queue names', () => {
    const names = Object.values(QUEUES);
    expect(new Set(names).size).toBe(names.length);
  });
});

import { describe, expect, it } from 'vitest';
import { customerChannel } from './channels.js';
import { type EmailOrder, renderOrderConfirmed } from './email-templates.js';
import { emailBackoffMs } from './outbox-events.js';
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

describe('email templates [R-MAIL-1]', () => {
  const order: EmailOrder = {
    number: 42,
    currency: 'GBP',
    deliveryCountry: 'GB',
    vatRateBp: 2000,
    couponCode: 'FURN20',
    subtotalMinor: 74000,
    discountMinor: 10000,
    vatMinor: 12800,
    totalMinor: 76800,
    lines: [{ name: 'Oak <Sofa>', quantity: 1, unitPriceMinor: 50000, totalMinor: 48000 }],
    orderUrl: 'http://localhost:8080/orders/x',
  };

  it('includes number, lines, discount with code, VAT rate, total, country and link', () => {
    const email = renderOrderConfirmed(order);
    expect(email.subject).toBe('Order FN-000042 confirmed');
    for (const part of [
      'Oak <Sofa> × 1',
      'Discount (FURN20): −£100.00',
      'VAT (20%): £128.00',
      'Total: £768.00',
      'United Kingdom',
      order.orderUrl,
    ]) {
      expect(email.text).toContain(part);
    }
    expect(email.html).toContain('Oak &lt;Sofa&gt;');
    expect(email.html).not.toContain('<Sofa>');
  });
});

describe('emailBackoffMs [R-MAIL-2]', () => {
  it('doubles from 2 s, caps at 5 min, jitters ±20 %', () => {
    expect([1, 2, 3, 9, 20].map((n) => emailBackoffMs(n, () => 0.5))).toEqual([
      2000, 4000, 8000, 300_000, 300_000,
    ]);
    expect(emailBackoffMs(1, () => 0)).toBe(1600);
    expect(emailBackoffMs(1, () => 1)).toBe(2400);
  });
});

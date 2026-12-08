import { faker } from '@faker-js/faker';
import { describe, expect, it } from 'vitest';
import { aCoupon, aCustomer, aProduct, headphones, item, sofa } from '../test/builders.js';
import { productId } from './ids.js';
import { mergeItems, priceOrder, quoteOrder, type PriceOrderInput } from './pricing.js';

const alice = aCustomer();
const furn20 = aCoupon({ code: 'FURN20', discountPercentage: 20, category: 'furniture' });

describe('priceOrder — worked example from business-rules §7', () => {
  const result = priceOrder({
    customer: alice,
    products: [sofa, headphones],
    items: [item(sofa, 1), item(headphones, 2)],
    couponCode: 'FURN20',
    coupon: furn20,
  });

  it('prices the furniture line with the discount before VAT [R-CPN-4, R-CALC-2]', () => {
    expect(result.ok && result.value.lines[0]).toMatchObject({
      productId: 'prd_oak_sofa',
      netMinor: 50000,
      discountMinor: 10000,
      vatMinor: 8000,
      totalMinor: 48000,
      couponApplied: true,
    });
  });

  it('leaves the electronics line undiscounted [R-CPN-3]', () => {
    expect(result.ok && result.value.lines[1]).toMatchObject({
      productId: 'prd_headphones',
      netMinor: 24000,
      discountMinor: 0,
      vatMinor: 4800,
      totalMinor: 28800,
      couponApplied: false,
    });
  });

  it('totals £768.00 with 20% GB VAT [R-CALC-3]', () => {
    expect(result.ok && result.value).toMatchObject({
      currency: 'GBP',
      vatRateBp: 2000,
      subtotalMinor: 74000,
      discountMinor: 10000,
      vatMinor: 12800,
      totalMinor: 76800,
      coupon: { code: 'FURN20', discountPercentage: 20, category: 'furniture' },
    });
  });
});

describe('priceOrder — currency, country and rounding', () => {
  it('uses the EUR price list and 23% IE VAT for an IE/EUR customer [R-PRICE-2, R-VAT-1]', () => {
    const r = priceOrder({
      customer: aCustomer({ deliveryCountry: 'IE', orderCurrency: 'EUR' }),
      products: [sofa],
      items: [item(sofa, 1)],
    });
    expect(r.ok && r.value).toMatchObject({
      currency: 'EUR',
      vatRateBp: 2300,
      subtotalMinor: 58000,
      vatMinor: 13340,
      totalMinor: 71340,
    });
  });

  it('takes VAT from the delivery country, not the currency (GB customer paying EUR) [R-CUST-2]', () => {
    const r = priceOrder({
      customer: aCustomer({ deliveryCountry: 'GB', orderCurrency: 'EUR' }),
      products: [sofa],
      items: [item(sofa, 1)],
    });
    expect(r.ok && r.value).toMatchObject({ currency: 'EUR', vatRateBp: 2000, vatMinor: 11600 });
  });

  it('rounds VAT half-up per line (IE: 1999 → 460) [R-CALC-1]', () => {
    const notebook = aProduct({ id: productId('prd_notebook'), priceEurMinor: 1999 });
    const r = priceOrder({
      customer: aCustomer({ deliveryCountry: 'IE', orderCurrency: 'EUR' }),
      products: [notebook],
      items: [item(notebook, 1)],
    });
    expect(r.ok && r.value.vatMinor).toBe(460);
  });

  it('rounds per line, not on the order total', () => {
    // Three lines of 2 at 23%: 0.46 → 0 each, whereas order-level rounding would give 1.
    const a = aProduct({ id: productId('prd_a'), priceEurMinor: 2 });
    const b = aProduct({ id: productId('prd_b'), priceEurMinor: 2 });
    const c = aProduct({ id: productId('prd_c'), priceEurMinor: 2 });
    const r = priceOrder({
      customer: aCustomer({ deliveryCountry: 'IE', orderCurrency: 'EUR' }),
      products: [a, b, c],
      items: [item(a, 1), item(b, 1), item(c, 1)],
    });
    expect(r.ok && r.value.vatMinor).toBe(0); // order-level would be roundHalfUp(6 × 0.23) = 1
  });
});

describe('priceOrder — coupons', () => {
  it('applies a null-category coupon to every line [R-CPN-3]', () => {
    const r = priceOrder({
      customer: alice,
      products: [sofa, headphones],
      items: [item(sofa, 1), item(headphones, 2)],
      couponCode: 'WELCOME10',
      coupon: aCoupon(),
    });
    expect(r.ok && r.value.lines.map((l) => l.discountMinor)).toEqual([5000, 2400]);
  });

  it.each([
    {
      name: 'no applicable line',
      coupon: furn20,
      items: [item(headphones, 1)],
      code: 'COUPON_NOT_APPLICABLE',
    },
    {
      name: 'expired coupon',
      coupon: aCoupon({ expired: true }),
      items: [item(sofa, 1)],
      code: 'COUPON_EXPIRED',
    },
    {
      name: 'used coupon',
      coupon: aCoupon({ usedAt: new Date('2026-01-01') }),
      items: [item(sofa, 1)],
      code: 'COUPON_ALREADY_USED',
    },
    { name: 'unknown code', coupon: null, items: [item(sofa, 1)], code: 'COUPON_NOT_FOUND' },
  ])('rejects the order for $name with $code [R-CPN-2]', ({ coupon, items, code }) => {
    const r = priceOrder({
      customer: alice,
      products: [sofa, headphones],
      items,
      couponCode: 'X',
      coupon,
    });
    expect(!r.ok && r.error.code).toBe(code);
  });

  it('ignores an empty coupon code', () => {
    const r = priceOrder({
      customer: alice,
      products: [sofa],
      items: [item(sofa, 1)],
      couponCode: '  ',
    });
    expect(r.ok && r.value.coupon).toBeNull();
  });
});

describe('priceOrder — items and products', () => {
  it('rejects a product not sold in the customer currency [R-PRICE-2]', () => {
    const desk = aProduct({ id: productId('prd_desk'), priceEurMinor: null });
    const r = priceOrder({
      customer: aCustomer({ orderCurrency: 'EUR' }),
      products: [desk],
      items: [item(desk, 1)],
    });
    expect(r).toEqual({
      ok: false,
      error: {
        code: 'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
        details: { productIds: ['prd_desk'], currency: 'EUR' },
      },
    });
  });

  it('rejects unknown products, listing them', () => {
    const r = priceOrder({
      customer: alice,
      products: [sofa],
      items: [item(sofa, 1), { productId: productId('prd_nope'), quantity: 1 }],
    });
    expect(r).toEqual({
      ok: false,
      error: { code: 'PRODUCT_NOT_FOUND', details: { productIds: ['prd_nope'] } },
    });
  });

  it('merges duplicate product lines [R-ORD-1]', () => {
    const r = priceOrder({
      customer: alice,
      products: [sofa],
      items: [item(sofa, 1), item(sofa, 2)],
    });
    expect(r.ok && r.value.lines).toHaveLength(1);
    expect(r.ok && r.value.lines[0]?.quantity).toBe(3);
  });

  it.each([
    { name: 'no items', items: [] },
    { name: 'quantity 0', items: [item(sofa, 0)] },
    { name: 'quantity 21', items: [item(sofa, 21)] },
    { name: 'merged quantity 21', items: [item(sofa, 11), item(sofa, 10)] },
    { name: 'fractional quantity', items: [item(sofa, 1.5)] },
  ])('rejects $name [R-ORD-1]', ({ items }) => {
    const r = priceOrder({ customer: alice, products: [sofa], items });
    expect(!r.ok && r.error.code).toBe('INVALID_ORDER_ITEMS');
  });

  it('rejects more than 20 distinct products [R-ORD-1]', () => {
    const products = Array.from({ length: 21 }, (_, i) =>
      aProduct({ id: productId(`prd_${String(i)}`) }),
    );
    const r = priceOrder({ customer: alice, products, items: products.map((p) => item(p, 1)) });
    expect(!r.ok && r.error.code).toBe('INVALID_ORDER_ITEMS');
  });

  it('keeps first-appearance order when merging', () => {
    expect(mergeItems([item(sofa, 1), item(headphones, 1), item(sofa, 1)])).toEqual([
      item(sofa, 2),
      item(headphones, 1),
    ]);
  });
});

describe('quoteOrder — checkout preview', () => {
  it('reports a rejected coupon with its reason and prices without it [R-CPN-7]', () => {
    const r = quoteOrder({
      customer: alice,
      products: [headphones],
      items: [item(headphones, 1)],
      couponCode: 'furn20',
      coupon: furn20,
    });
    expect(r.ok && r.value).toMatchObject({
      coupon: { status: 'rejected', code: 'FURN20', reason: 'COUPON_NOT_APPLICABLE' },
      discountMinor: 0,
      totalMinor: 14400,
    });
  });

  it('reports an applied coupon and gives the same totals as priceOrder', () => {
    const input: PriceOrderInput = {
      customer: alice,
      products: [sofa, headphones],
      items: [item(sofa, 1), item(headphones, 2)],
      couponCode: 'FURN20',
      coupon: furn20,
    };
    const quote = quoteOrder(input);
    const priced = priceOrder(input);
    expect(quote.ok && quote.value.coupon).toEqual({
      status: 'applied',
      code: 'FURN20',
      discountPercentage: 20,
      category: 'furniture',
    });
    expect(quote.ok && quote.value.totalMinor).toBe(priced.ok && priced.value.totalMinor);
  });

  it('still fails for invalid items (nothing to preview)', () => {
    expect(quoteOrder({ customer: alice, products: [], items: [] }).ok).toBe(false);
  });
});

describe('pricing invariants (seeded random orders) [R-CALC-3]', () => {
  faker.seed(20261208);
  const categories = ['furniture', 'electronics', null] as const;
  const cases = Array.from({ length: 200 }, (_, n) => {
    const products = Array.from({ length: faker.number.int({ min: 1, max: 20 }) }, (_, i) =>
      aProduct({
        id: productId(`prd_${String(n)}_${String(i)}`),
        category: faker.helpers.arrayElement(categories),
        priceGbpMinor: faker.number.int({ min: 0, max: 2_000_000 }),
        priceEurMinor: faker.number.int({ min: 0, max: 2_000_000 }),
      }),
    );
    return {
      n,
      customer: aCustomer({
        deliveryCountry: faker.helpers.arrayElement(['GB', 'IE'] as const),
        orderCurrency: faker.helpers.arrayElement(['GBP', 'EUR'] as const),
      }),
      products,
      items: products.map((p) => item(p, faker.number.int({ min: 1, max: 20 }))),
      coupon: aCoupon({
        discountPercentage: faker.number.int({ min: 1, max: 100 }),
        category: faker.helpers.arrayElement(categories),
      }),
    };
  });

  it.each(cases)(
    'order #$n: integer, non-negative, total = subtotal − discount + vat, discount ≤ subtotal',
    ({ customer, products, items, coupon }) => {
      const r = quoteOrder({ customer, products, items, couponCode: coupon.code, coupon });
      expect(r.ok).toBe(true);
      const q = r.ok ? r.value : null;
      const amounts =
        q === null
          ? []
          : [
              q.subtotalMinor,
              q.discountMinor,
              q.vatMinor,
              q.totalMinor,
              ...q.lines.flatMap((l) => [l.netMinor, l.discountMinor, l.vatMinor, l.totalMinor]),
            ];
      expect(amounts.every((a) => Number.isSafeInteger(a) && a >= 0)).toBe(true);
      expect(q?.totalMinor).toBe(
        (q?.subtotalMinor ?? 0) - (q?.discountMinor ?? 0) + (q?.vatMinor ?? 0),
      );
      expect((q?.discountMinor ?? 0) <= (q?.subtotalMinor ?? 0)).toBe(true);
      expect(
        q?.lines.every((l) => l.totalMinor === l.netMinor - l.discountMinor + l.vatMinor),
      ).toBe(true);
    },
  );
});

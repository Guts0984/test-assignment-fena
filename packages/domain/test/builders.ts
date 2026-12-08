// Test data builders: override only what a test cares about (testing skill §3.4).
import type { Product } from '../src/catalog.js';
import type { Coupon } from '../src/coupons.js';
import { couponId, customerId, productId } from '../src/ids.js';
import type { PricingCustomer } from '../src/pricing.js';

export const aCustomer = (overrides: Partial<PricingCustomer> = {}): PricingCustomer => ({
  id: customerId('cus_alice'),
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
  ...overrides,
});

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: productId('prd_test'),
  name: 'Test product',
  category: null,
  inStock: 10,
  allowSellingWhenOutOfStock: false,
  priceGbpMinor: 1000,
  priceEurMinor: 1200,
  ...overrides,
});

export const aCoupon = (overrides: Partial<Coupon> = {}): Coupon => ({
  id: couponId('00000000-0000-7000-8000-000000000001'),
  customerId: customerId('cus_alice'),
  code: 'WELCOME10',
  discountPercentage: 10,
  category: null,
  expired: false,
  usedAt: null,
  ...overrides,
});

export const sofa = aProduct({
  id: productId('prd_oak_sofa'),
  name: 'Oak Frame Sofa',
  category: 'furniture',
  priceGbpMinor: 50000,
  priceEurMinor: 58000,
});

export const headphones = aProduct({
  id: productId('prd_headphones'),
  name: 'Studio Headphones',
  category: 'electronics',
  priceGbpMinor: 12000,
  priceEurMinor: 13900,
});

export const item = (product: Product, quantity: number) => ({ productId: product.id, quantity });

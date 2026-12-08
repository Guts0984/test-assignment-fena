// Pure mapping from the "existing system" shapes to table rows.
import type { SeedCustomer, SeedProduct } from './data.js';

export const toCustomerRow = (customer: SeedCustomer, passwordHash: string) => ({
  id: customer.id,
  name: customer.name,
  email: customer.email,
  passwordHash,
  deliveryCountry: customer.deliveryCountry,
  orderCurrency: customer.orderCurrency,
  completedOrdersCount: customer.completedOrdersCount,
  abandonedOrdersCount: customer.abandonedOrdersCount,
});

export const toCouponRows = (customer: SeedCustomer) =>
  customer.discountCoupons.map((c) => ({
    customerId: customer.id,
    code: c.code.toUpperCase(),
    discountPercentage: c.discountPercentage,
    category: c.category,
    expired: c.expired,
  }));

export const toProductRow = (p: SeedProduct) => ({
  id: p.id,
  name: p.name,
  shortDescription: p.shortDescription,
  inStock: p.inStock,
  allowSellingWhenOutOfStock: p.allowSellingWhenOutOfStock,
  category: p.category,
  priceGbpMinor: p.priceList.gbpMinor ?? null,
  priceEurMinor: p.priceList.eurMinor ?? null,
});

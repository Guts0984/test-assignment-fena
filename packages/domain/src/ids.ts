/** Branded ids: a CustomerId can't be passed where an OrderId is expected. */
declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

export type CustomerId = Brand<string, 'CustomerId'>;
export type ProductId = Brand<string, 'ProductId'>;
export type OrderId = Brand<string, 'OrderId'>;
export type CouponId = Brand<string, 'CouponId'>;

// Constructors for validated boundaries (after zod parsing / DB reads).
export const customerId = (value: string): CustomerId => value as CustomerId;
export const productId = (value: string): ProductId => value as ProductId;
export const orderId = (value: string): OrderId => value as OrderId;
export const couponId = (value: string): CouponId => value as CouponId;

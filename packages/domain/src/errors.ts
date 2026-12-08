// Business error codes produced by pure domain functions. packages/api-schema
// builds the API error codes from DOMAIN_ERROR_CODES plus transport-level codes.
import type { ProductId } from './ids.js';

export const COUPON_ERROR_CODES = [
  'COUPON_NOT_FOUND',
  'COUPON_EXPIRED',
  'COUPON_ALREADY_USED',
  'COUPON_NOT_APPLICABLE',
] as const;
export type CouponErrorCode = (typeof COUPON_ERROR_CODES)[number];

export const DOMAIN_ERROR_CODES = [
  'CUSTOMER_NOT_FOUND',
  'EMAIL_MISMATCH',
  'INVALID_ORDER_ITEMS',
  'PRODUCT_NOT_FOUND',
  'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
  ...COUPON_ERROR_CODES,
  'ORDER_NOT_PAYABLE',
  'ORDER_EXPIRED',
  'ORDER_NOT_REFUNDABLE',
  'INVALID_TRANSITION',
] as const;
export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export type DomainError =
  | { readonly code: 'CUSTOMER_NOT_FOUND'; readonly details?: undefined }
  | { readonly code: 'EMAIL_MISMATCH'; readonly details?: undefined }
  | { readonly code: 'INVALID_ORDER_ITEMS'; readonly details: { readonly reason: string } }
  | {
      readonly code: 'PRODUCT_NOT_FOUND';
      readonly details: { readonly productIds: readonly ProductId[] };
    }
  | {
      readonly code: 'PRODUCT_NOT_AVAILABLE_IN_CURRENCY';
      readonly details: { readonly productIds: readonly ProductId[]; readonly currency: string };
    }
  | { readonly code: CouponErrorCode; readonly details: { readonly couponCode: string } }
  | { readonly code: 'ORDER_NOT_PAYABLE'; readonly details: { readonly paymentStatus: string } }
  | { readonly code: 'ORDER_EXPIRED'; readonly details: { readonly expiresAt: string } }
  | { readonly code: 'ORDER_NOT_REFUNDABLE'; readonly details: { readonly paymentStatus: string } }
  | {
      readonly code: 'INVALID_TRANSITION';
      readonly details: {
        readonly event: string;
        readonly orderStatus: string;
        readonly paymentStatus: string;
      };
    };

// Compile-time guard: DOMAIN_ERROR_CODES lists exactly the codes of DomainError.
type SameUnion<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const _codesMatchErrors: SameUnion<DomainError['code'], DomainErrorCode> = true;

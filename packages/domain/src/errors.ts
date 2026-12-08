// Business error codes produced by pure domain functions. packages/contracts
// re-exports these alongside transport-level codes (VALIDATION_FAILED, …).
import type { ProductId } from './ids.js';

export type CouponErrorCode =
  'COUPON_NOT_FOUND' | 'COUPON_EXPIRED' | 'COUPON_ALREADY_USED' | 'COUPON_NOT_APPLICABLE';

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

export type DomainErrorCode = DomainError['code'];

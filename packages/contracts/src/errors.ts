import { z } from 'zod';

/** Every error code the Orders API or the BFF can return (docs/api.md). */
export const ERROR_CODES = [
  // transport / auth
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'ROUTE_NOT_FOUND',
  'CSRF_REJECTED',
  'UPSTREAM_UNAVAILABLE',
  'INVALID_CREDENTIALS',
  'TOO_MANY_ATTEMPTS',
  'RATE_LIMITED',
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_REUSED',
  'INTERNAL_ERROR',
  // business (mirrors @fena/domain DomainErrorCode + orchestration codes)
  'CUSTOMER_NOT_FOUND',
  'EMAIL_MISMATCH',
  'INVALID_ORDER_ITEMS',
  'PRODUCT_NOT_FOUND',
  'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
  'INSUFFICIENT_STOCK',
  'COUPON_NOT_FOUND',
  'COUPON_EXPIRED',
  'COUPON_ALREADY_USED',
  'COUPON_NOT_APPLICABLE',
  'ORDER_NOT_FOUND',
  'ORDER_NOT_PAYABLE',
  'ORDER_EXPIRED',
  'ORDER_NOT_REFUNDABLE',
  'INVALID_TRANSITION',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const errorCodeSchema = z.enum(ERROR_CODES);

/** `{ error: { code, message, details? }, requestId }` — the only error shape on the wire. */
export const errorBodySchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
  requestId: z.string().optional(),
});

export type ErrorBody = z.infer<typeof errorBodySchema>;

/** Default human-readable messages (the UI may localise by code). */
export const ERROR_MESSAGES = {
  VALIDATION_FAILED: 'The request is invalid',
  UNAUTHENTICATED: 'Authentication required',
  ROUTE_NOT_FOUND: 'Not found',
  CSRF_REJECTED: 'Request rejected',
  UPSTREAM_UNAVAILABLE: 'Service temporarily unavailable',
  INVALID_CREDENTIALS: 'Email or password is incorrect',
  TOO_MANY_ATTEMPTS: 'Too many failed attempts, try again later',
  RATE_LIMITED: 'Too many requests',
  IDEMPOTENCY_KEY_REQUIRED: 'Idempotency-Key header is required',
  IDEMPOTENCY_KEY_REUSED: 'Idempotency-Key was already used for a different request',
  INTERNAL_ERROR: 'Something went wrong',
  CUSTOMER_NOT_FOUND: 'No customer with this email address',
  EMAIL_MISMATCH: 'Email must match the signed-in account',
  INVALID_ORDER_ITEMS: 'The order items are invalid',
  PRODUCT_NOT_FOUND: 'Product not found',
  PRODUCT_NOT_AVAILABLE_IN_CURRENCY: 'Product is not available in your currency',
  INSUFFICIENT_STOCK: 'Not enough stock',
  COUPON_NOT_FOUND: 'Coupon not found',
  COUPON_EXPIRED: 'Coupon has expired',
  COUPON_ALREADY_USED: 'Coupon has already been used',
  COUPON_NOT_APPLICABLE: 'Coupon does not apply to any item in the order',
  ORDER_NOT_FOUND: 'Order not found',
  ORDER_NOT_PAYABLE: 'Order cannot be paid in its current state',
  ORDER_EXPIRED: 'Order has expired',
  ORDER_NOT_REFUNDABLE: 'Order cannot be refunded in its current state',
  INVALID_TRANSITION: 'Invalid order state change',
} as const satisfies Record<ErrorCode, string>;

# HTTP API contracts

Two layers (BFF pattern):

| Layer                                                                    | Who calls it           | Base                                    | Auth                                                                            |
| ------------------------------------------------------------------------ | ---------------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| **BFF API** (Next.js Route Handlers, `apps/web/app/api/**/route.ts` → `src/_app/api-routes`) | Browser only           | `/api` via nginx `:8080`                | httpOnly cookie `fena_sid` (set/cleared by the BFF) + Origin check on mutations |
| **Orders API** (NestJS, internal)                                        | BFF only (server-side) | `http://nginx:8081/v1` (Docker network) | `X-Internal-Token: <INTERNAL_API_TOKEN>` + `Authorization: Session <token>`     |

The tables below describe the **Orders API**. The BFF mirrors the same resources under `/api/*` (minus `/v1`) and differs only where listed in "BFF specifics". All schemas live in `packages/api-schema` (zod); the BFF validates Orders API responses before returning them.

### BFF specifics

- `POST /api/auth/login` → calls `POST /v1/auth/sessions` → receives `{ sessionToken, expiresAt, customer }` → sets `fena_sid` cookie (`HttpOnly; SameSite=Lax; Path=/; Secure=${COOKIE_SECURE}; Expires`) → returns `{ customer }` only (token never reaches JS).
- `POST /api/auth/logout` → `DELETE /v1/auth/sessions/current` → clears cookie.
- Every BFF → API call adds: `X-Internal-Token`, `Authorization: Session <cookie value>`, `X-Client-Ip` (from nginx `X-Real-IP`), `X-Request-Id`, and forwards `Idempotency-Key`.
- CSRF: the proxy (`apps/web/proxy.ts`) rejects any non-GET `/api/*` request whose `Origin`/`Sec-Fetch-Site` isn't same-origin → 403 `CSRF_REJECTED`. Bodies must be `content-type: application/json` (else 400 `VALIDATION_FAILED`), so a plain HTML form can't post either.
- Orders API 401 → BFF clears cookie and returns 401; API unreachable/5xx → 503 `UPSTREAM_UNAVAILABLE` (no internal details leaked).
- View-model endpoint (BFF-only): `GET /api/views/order/:id` → order detail (timeline included), refetched by the order page after live updates. The checkout view model (`{ customer, coupons }`) is loaded server-side only, so it has no route.
- `GET /api/orders/events` streams the Orders API SSE (`/v1/orders/events`) through a Route Handler (`ReadableStream`, aborted on client disconnect).

## Conventions (Orders API)

- Auth: `X-Internal-Token` must match `INTERNAL_API_TOKEN` (else 401 `UNAUTHENTICATED`, logged as security event); `Authorization: Session <token>` resolves to a customer via Redis (else 401). No cookies at this layer.
- Client IP for lockout/rate limiting = `X-Client-Ip` header, trusted **only** when the internal token is valid.
- Mutations accept `Idempotency-Key: <uuid>` header (required for `POST /orders`, `/payments`, `/refund`).
- Every response has `X-Request-Id`. Data responses that involve time include `serverTime` (ISO).
- Money fields are integers in minor units + `currency`.
- Pagination: cursor-based `?cursor=<opaque>&limit=20` → `{ items, nextCursor | null }`.
- Error body:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Not enough stock for 1 item",
    "details": { "items": [{ "productId": "prd_speaker", "available": 2 }] }
  },
  "requestId": "…"
}
```

## Endpoints

| Method & path                      | Body / query                                                         | Success                                                                                                             | Errors                                                                                                                                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/auth/sessions`           | `{ email, password }`                                                | 201 `{ sessionToken, expiresAt, customer }`                                                                         | 400 VALIDATION_FAILED · 401 INVALID_CREDENTIALS · 429 TOO_MANY_ATTEMPTS (Retry-After) · (429 RATE_LIMITED comes from nginx at the BFF edge)                                                                    |
| `DELETE /v1/auth/sessions/current` | —                                                                    | 204                                                                                                                 | —                                                                                                                                                                                                              |
| `GET /v1/auth/me`                  | —                                                                    | 200 `{ customer: { id, name, email, deliveryCountry, orderCurrency, completedOrdersCount, abandonedOrdersCount } }` | 401                                                                                                                                                                                                            |
| `GET /v1/products`                 | `search?, category? (furniture\|electronics\|none), cursor?, limit?` | 200 `{ items: ProductView[], nextCursor }`                                                                          | 401                                                                                                                                                                                                            |
| `GET /v1/products/:id`             | —                                                                    | 200 `ProductView`                                                                                                   | 404 PRODUCT_NOT_FOUND                                                                                                                                                                                          |
| `GET /v1/me/coupons`               | —                                                                    | 200 `{ items: CouponView[] }`                                                                                       | 401                                                                                                                                                                                                            |
| `POST /v1/orders/quote`            | `{ items: [{productId, quantity}], couponCode? }`                    | 200 `Quote` (lines + totals + coupon evaluation)                                                                    | 422 VALIDATION_FAILED · PRODUCT_NOT_FOUND · PRODUCT_NOT_AVAILABLE_IN_CURRENCY · COUPON_* · INSUFFICIENT_STOCK (soft: returned as `warnings`, not error)                                                        |
| `POST /v1/orders`                  | `{ email, items, couponCode? }`                                      | 201 `OrderDetail`                                                                                                   | 422 CUSTOMER_NOT_FOUND · EMAIL_MISMATCH · COUPON_NOT_FOUND · COUPON_EXPIRED · COUPON_ALREADY_USED · COUPON_NOT_APPLICABLE · PRODUCT_NOT_AVAILABLE_IN_CURRENCY · IDEMPOTENCY_KEY_REUSED; 409 INSUFFICIENT_STOCK |
| `GET /v1/orders`                   | `status?, cursor?, limit?`                                           | 200 `{ items: OrderSummary[], nextCursor, serverTime }`                                                             | 401                                                                                                                                                                                                            |
| `GET /v1/orders/:id`               | —                                                                    | 200 `OrderDetail`                                                                                                   | 404 ORDER_NOT_FOUND                                                                                                                                                                                            |
| `POST /v1/orders/:id/payments`     | `{ outcome: "success"\|"failure", failureReason? }`                  | 200 `OrderDetail` (with new attempt)                                                                                | 404 · 409 ORDER_NOT_PAYABLE · 409 ORDER_EXPIRED · 409 COUPON_ALREADY_USED                                                                                                                                      |
| `POST /v1/orders/:id/refund`       | —                                                                    | 202 `OrderDetail` (refund_pending)                                                                                  | 404 · 409 ORDER_NOT_REFUNDABLE                                                                                                                                                                                 |
| `GET /v1/orders/events`            | SSE                                                                  | `text/event-stream`                                                                                                 | 401                                                                                                                                                                                                            |
| `GET /v1/health`                   | —                                                                    | 200 `{ status, info: { db, redis } }`                                                                               | 503                                                                                                                                                                                                            |

## Types (abridged)

```ts
type ProductView = {
  id; name; shortDescription; category: "furniture" | "electronics" | null;
  currency: "GBP" | "EUR"; unitPriceMinor: number | null; unitPriceInclVatMinor: number | null;
  stock: { availability: "available" | "low_stock" | "backorder" | "out_of_stock" | "not_sold_in_currency"; remaining: number | null };
};
type CouponView = { code; discountPercentage; category; status: "available" | "expired" | "used" };
type QuoteLine = { productId; name; category; unitPriceMinor; quantity; netMinor; discountMinor; vatMinor; totalMinor; couponApplied: boolean };
type Quote = { currency; deliveryCountry; vatRateBp; lines: QuoteLine[]; subtotalMinor; discountMinor; vatMinor; totalMinor;
  coupon: null | { code; discountPercentage; category; status: "applied" } | { code; status: "rejected"; reason: CouponErrorCode };
  warnings: Array<{ code: "INSUFFICIENT_STOCK"; productId; requested; available }> };
type OrderSummary = { id; number: "FN-000123"; orderStatus; paymentStatus; currency; totalMinor; itemCount; createdAt; expiresAt };
type OrderDetail = OrderSummary & { email; deliveryCountry; vatRateBp; coupon: {...} | null; lines: QuoteLine[];
  subtotalMinor; discountMinor; vatMinor; paidAt; expiredAt; refundedAt;
  actions: { canPay: boolean; canRefund: boolean };        // computed by domain, UI trusts it
  paymentAttempts: Array<{ id; outcome; failureReason; createdAt }>;
  emailNotification: { status: EmailStatus; attempts: number; lastError: string | null } | null;  // A21
  timeline: Array<{ id; type; createdAt; data }>; serverTime };
```

## SSE events (`GET /v1/orders/events`, streamed to the browser as `GET /api/orders/events`)

```
event: order.updated
id: <order_events.id>
data: {"orderId":"…","orderStatus":"confirmed","paymentStatus":"paid","eventType":"payment_succeeded","at":"…"}

event: ping          (every 15s, data: {"serverTime":"…"})

event: ready         (first frame on connect; carries retry: 3000 and serverTime)
```

Client reaction: invalidate TanStack Query keys `['orders']` and `['order', orderId]`; toast for terminal changes (paid, expired, refunded, email failed).

## Error codes (`packages/api-schema/errors.ts`)

`VALIDATION_FAILED, UNAUTHENTICATED, ROUTE_NOT_FOUND, CSRF_REJECTED (BFF), UPSTREAM_UNAVAILABLE (BFF), INVALID_CREDENTIALS, TOO_MANY_ATTEMPTS, RATE_LIMITED, CUSTOMER_NOT_FOUND, EMAIL_MISMATCH, PRODUCT_NOT_FOUND, PRODUCT_NOT_AVAILABLE_IN_CURRENCY, INSUFFICIENT_STOCK, COUPON_NOT_FOUND, COUPON_EXPIRED, COUPON_ALREADY_USED, COUPON_NOT_APPLICABLE, ORDER_NOT_FOUND, ORDER_NOT_PAYABLE, ORDER_EXPIRED, ORDER_NOT_REFUNDABLE, INVALID_ORDER_ITEMS (422: empty / >20 lines / qty outside 1–20 after merging duplicates), INVALID_TRANSITION (409), IDEMPOTENCY_KEY_REUSED, IDEMPOTENCY_KEY_REQUIRED, INTERNAL_ERROR`

HTTP mapping lives in one table in `apps/api/src/common/error-http-map.ts` (exhaustive `satisfies Record<ErrorCode, number>`).

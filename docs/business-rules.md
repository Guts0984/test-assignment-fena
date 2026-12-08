# Business rules & assumptions

Authoritative spec for the Orders module. Code in `packages/domain` implements this file one-to-one; tests reference rule ids (e.g. `R-PRICE-3`).

## 1. Customers & market

- **R-CUST-1** Customers are pre-existing (seeded). Registration/management are out of scope.
- **R-CUST-2** `deliveryCountry ∈ {GB, IE}` and `orderCurrency ∈ {GBP, EUR}` come from the customer profile and are **not editable at checkout**. They are independent: a GB customer may pay in EUR and vice versa (seed covers this).
- **R-CUST-3** An order is snapshotted with the customer's country, currency and email at creation time.

## 2. Identification & auth (demo stub)

- **R-AUTH-1** Customers sign in with email + password (seeded demo password). PDF puts auth out of scope; this exists only to scope "my orders" and to demonstrate brute-force protection.
- **R-AUTH-2** Checkout asks for an email (PDF §7.1). Server checks, in order: customer with that email exists → else `CUSTOMER_NOT_FOUND` (422); email equals signed-in customer's email (case-insensitive, trimmed) → else `EMAIL_MISMATCH` (422).
- **R-AUTH-3 (lockout)** Failed logins are counted per **(normalised email, client IP)**. 5 failures within 15 min → that pair is locked 15 min (`TOO_MANY_ATTEMPTS`, `Retry-After`). The same email from another IP is unaffected → an attacker only blocks himself.
- **R-AUTH-4** Per-IP cap across all emails: 30 failed logins / 15 min → IP blocked for login 15 min. nginx additionally limits the BFF login route `/api/auth/login` to 10 req/min/IP (burst 5) and all `/api/*` to 20 r/s/IP (burst 40). The client IP reaches the Orders API as `X-Client-Ip` set by the BFF from nginx's `X-Real-IP`.
- **R-AUTH-5** Successful login clears the (email, IP) counter. Unknown email and wrong password return the identical error and similar latency (dummy argon2 verify).

## 3. Catalogue & prices

- **R-PRICE-1** Prices are stored in minor units, **excluding VAT**, per currency (`gbpMinor`, `eurMinor`, both optional).
- **R-PRICE-2** Unit price = the price in the customer's `orderCurrency`. If missing → product is `not_sold_in_currency`: shown disabled ("Not available in EUR"), rejected by API (`PRODUCT_NOT_AVAILABLE_IN_CURRENCY`).
- **R-PRICE-3** Prices are snapshotted into `order_items` at creation; later catalogue changes don't affect existing orders.

## 4. Stock

- **R-STOCK-1** Availability label: `inStock ≥ 5` → `available`; `1–4` → `low_stock` ("Only N left"); `≤ 0` and `allowSellingWhenOutOfStock` → `backorder`; `≤ 0` and not allowed → `out_of_stock` (cannot add).
- **R-STOCK-2** Stock is **reserved at order creation** by an atomic conditional decrement: allowed iff `inStock ≥ qty` OR `allowSellingWhenOutOfStock` (stock may go negative = backorder). Otherwise `INSUFFICIENT_STOCK` (409, details list product ids + available qty). All-or-nothing per order.
- **R-STOCK-3** Reserved stock is **released** (incremented back) when the order expires or is refunded. Not released on a failed payment attempt (order can still be retried).
- **R-STOCK-4** Products are locked in ascending id order within the transaction to avoid deadlocks.

## 5. Order composition

- **R-ORD-1** 1–20 distinct products per order; quantity per line 1–20; duplicate product ids in the request are merged.
- **R-ORD-2** Human-readable number `FN-000123` from a sequence; internal id is UUIDv7.
- **R-ORD-3** Creation is idempotent per `Idempotency-Key` header (24 h, per customer). Same key + same body → same response; same key + different body → `IDEMPOTENCY_KEY_REUSED` (422).

## 6. Coupons

Source: `customer.discountCoupons` only (each coupon belongs to exactly one customer).

- **R-CPN-1** At most **one coupon per order**, optional.
- **R-CPN-2** Eligible iff: belongs to the ordering customer, `expired = false`, not yet used (`usedAt IS NULL`), and at least one order line is applicable.
- **R-CPN-3** Applicability: `category = null` → all lines; `category = furniture|electronics` → **only lines whose product has that category**. No applicable line → `COUPON_NOT_APPLICABLE`.
- **R-CPN-4** Discount is applied **per applicable line, before VAT** (see §7).
- **R-CPN-5** Coupons are **single-use**. Validation happens at quote/creation; the coupon is **consumed atomically on successful payment** (`UPDATE … SET used_at = now(), used_order_id = $order WHERE id = $c AND used_at IS NULL`). If 0 rows (already used by another order paid in between) → payment rejected with `COUPON_ALREADY_USED` (409); order stays payable-until-expiry but UI tells the user to create a new order without it.
- **R-CPN-6** Refund does **not** restore the coupon. Expired/failed orders never consumed it, so nothing to restore.
- **R-CPN-7** Coupon list in UI shows each coupon with status `available | expired | used` and, at checkout, `not applicable to cart` with reason.

## 7. Pricing & VAT (all integers, minor units)

- **R-VAT-1** Standard VAT by **delivery country**: GB = 20% (`2000` bp), IE = 23% (`2300` bp). Rates live in `packages/domain/vat.ts` (single place to change). Applies to all products (PDF §7.1).
- **R-CALC-1** Rounding: `roundHalfUp(a × b / d) = floor((2·a·b + d) / (2·d))` for non-negative integers. Applied **per line**.
- **R-CALC-2** Per line *i*:
  - `net_i = unitPrice_i × qty_i`
  - `discount_i = applicable_i ? roundHalfUp(net_i × pct / 100) : 0`
  - `taxable_i = net_i − discount_i`
  - `vat_i = roundHalfUp(taxable_i × vatBp / 10000)`
  - `total_i = taxable_i + vat_i`
- **R-CALC-3** Order: `subtotal = Σnet`, `discount = Σdiscount`, `vat = Σvat`, `total = Σtotal`. Invariant: `total = subtotal − discount + vat`.
- **R-CALC-4** Display: prices in catalogue show ex-VAT price with "+ VAT" hint and the incl.-VAT price as secondary; checkout/order show the full breakdown. Formatting via `Intl.NumberFormat` (`en-GB` for GBP, `en-IE` for EUR).

Worked example (GB, GBP, coupon `FURN20` 20% furniture):

| Line | net | discount | taxable | VAT 20% | total |
|---|---|---|---|---|---|
| Oak sofa (furniture) £500.00 ×1 | 50000 | 10000 | 40000 | 8000 | 48000 |
| Headphones (electronics) £120.00 ×2 | 24000 | 0 | 24000 | 4800 | 28800 |
| **Order** | **74000** | **10000** | | **12800** | **76800** (£768.00) |

Rounding example (IE, 23%): taxable 1999 → VAT `roundHalfUp(1999×2300/10000)` = 460.

## 8. Status model

Two explicit statuses (PDF §7.5 "order and payment statuses"):

- `order_status`: `pending | confirmed | cancelled | refunded`
- `payment_status`: `awaiting_payment | failed | paid | expired | refund_pending | refunded`

| Event | From (order, payment) | To (order, payment) | Side effects |
|---|---|---|---|
| `created` | — | `pending, awaiting_payment` | reserve stock; outbox `order.created` (schedules expiry) |
| `payment_failed` | `pending, awaiting_payment \| failed` | `pending, failed` | attempt row |
| `payment_succeeded` | `pending, awaiting_payment \| failed` | `confirmed, paid` | consume coupon; `completedOrdersCount+1`; outbox `payment.succeeded` (email) |
| `expired` | `pending, awaiting_payment \| failed` | `cancelled, expired` | release stock; `abandonedOrdersCount+1` |
| `refund_requested` | `confirmed, paid` | `confirmed, refund_pending` | outbox `refund.requested` |
| `refund_completed` | `confirmed, refund_pending` | `refunded, refunded` | restock; outbox `refund.completed` (email) |
| `refund_failed` (retries exhausted) | `confirmed, refund_pending` | `confirmed, paid` | event, UI shows "Refund failed — try again" |

Anything else → `INVALID_TRANSITION` / `ORDER_NOT_PAYABLE` / `ORDER_NOT_REFUNDABLE` (409).

## 9. Payments (stub)

- **R-PAY-1** User chooses outcome `success` or `failure` (+ reason: `card_declined | insufficient_funds | authentication_failed`). No real provider.
- **R-PAY-2** Payable iff status allows (table above) **and** `now < expires_at` (checked in SQL, independent of whether the expiry job ran).
- **R-PAY-3** After failure the customer may retry (success or failure) until expiry. Every attempt is recorded (`payment_attempts`) and shown on the timeline.
- **R-PAY-4** Payment endpoint is idempotent per `Idempotency-Key`.
- **R-PAY-5** Payment response never waits for email (email is outbox → queue).

## 10. Expiry

- **R-EXP-1** `expires_at = created_at + PAYMENT_TTL_SECONDS` (default 600). Unpaid (`awaiting_payment` or `failed`) at `expires_at` → `expired`.
- **R-EXP-2** Executed server-side by the worker (delayed job per order + sweeper every 30 s). Independent of browser/customer activity and survives restarts.
- **R-EXP-3** Expiry is a conditional update; a payment that commits first wins; the losing side is a no-op.
- **R-EXP-4** UI countdown uses server `expiresAt` and `serverTime` from responses (clock-skew safe).

## 11. Confirmation & refund emails

- **R-MAIL-1** On `payment_succeeded`, send "Order confirmed" email with: order number, items (name, qty, unit price), subtotal, discount (+ code), VAT (rate), total, delivery country, link to order.
- **R-MAIL-2** Email failures never change order/payment status. Delivery via outbox → BullMQ `email` queue → 8 attempts, exponential backoff with jitter → `email_notifications.status = failed`; the job stays in the queue's failed list for 7 days and `pnpm --filter @fena/worker emails:retry` resends them.
- **R-MAIL-3** At-least-once delivery; dedupe by `email_notifications.id` used as SMTP `Message-ID`, and handler skips if already `sent`.
- **R-MAIL-4** Email status is visible on the order timeline (queued → sent / retrying (n) / failed).
- **R-MAIL-5** On `refund_completed`, send "Refund processed" email (same pipeline).

## 12. Refunds

- **R-REF-1** Only full refunds, only for `paid` orders. Request → `refund_pending` (202) → worker simulates provider (1–3 s, configurable failure rate `REFUND_FAILURE_RATE`, 5 attempts) → `refunded`.
- **R-REF-2** Refund restocks items and does not restore coupon; customer counters unchanged.
- **R-REF-3** No refund time window (assumption — would be a business policy in prod).

## 13. Visibility

- **R-VIS-1** Customers list/read/act only on their own orders. Foreign order id → 404 `ORDER_NOT_FOUND`.

## 14. Assumption log

Append here whenever a gap in the PDF is filled. Format: `A<n> — decision — reason`.

- A1 — Login with demo password added — needed to scope "my orders" and demo brute-force protection; PDF auth out of scope.
- A2 — Checkout email must match signed-in customer — honours PDF "must provide email" while preventing ordering on others' behalf.
- A3 — Country & currency fixed from profile — data model has them on the customer; PDF says nothing about choosing.
- A4 — Stock reserved at creation, released on expiry/refund — prevents overselling during 10-min window.
- A5 — Negative stock allowed when `allowSellingWhenOutOfStock` — models backorders.
- A6 — One coupon per order, single-use, consumed on payment, not restored on refund.
- A7 — Category coupon discounts matching lines only; null applies to all.
- A8 — Discount before VAT; per-line half-up rounding.
- A9 — Failed payment is retryable until expiry.
- A10 — Refund restocks; counters unchanged on refund; no refund window.
- A11 — `completedOrdersCount` increments on payment, `abandonedOrdersCount` on expiry.
- A12 — Order limits: ≤20 lines, qty 1–20.
- A13 — Unpriced products visible but disabled.
- A14 — VAT rates hard-coded (GB 20%, IE 23%) in one module; prod would use a tax service/table with effective dates.
- A15 — Next.js acts as BFF; Orders API is internal-only — keeps tokens/secrets server-side and lets the UI get screen-shaped data.
- A16 — The payment deadline is exclusive: an order is expired at `now >= expires_at` (a payment at exactly `expires_at` loses; matches the SQL guards `expires_at > now()` for pay / `<= now()` for expire).
- A17 — Coupon rejection precedence: not found/foreign → already used → expired → not applicable (a used coupon reports "used" even if also expired). Quotes report a rejected coupon with its reason and price without it; order creation fails with that code.
- A18 — Order-shape problems (no items, >20 distinct products, quantity outside 1–20 after merging duplicates) return `INVALID_ORDER_ITEMS` (422) from the domain, distinct from schema-level `VALIDATION_FAILED` (400), so the UI can explain the business limit.
- A19 — Lockout counts **attempts**, not failures: each login reserves a slot atomically before argon2 runs; a success clears the (email, IP) counter and returns its per-IP slot. A 6th attempt within the window (`LOGIN_WINDOW_SECONDS`) → 429 with `Retry-After`. This bounds a parallel burst to exactly 5 evaluated guesses (see docs/BUGS_FOUND.md #1). The "me" endpoint is `GET /v1/auth/me` (api.md), not `/v1/me` (PLAN typo).
- A20 — Catalogue view: `stock.remaining` = units in stock for `available`/`low_stock`, `0` for `out_of_stock`, `null` for `backorder` (unbounded) and `not_sold_in_currency`. `unitPriceInclVatMinor` is indicative (unit + VAT of the delivery country, half-up); order totals still apply VAT per line after discounts (§7). Listing is ordered by name (keyset cursor on `(name, id)`); `search` is a case-insensitive substring match on name and short description (`ILIKE`, wildcards escaped — the catalogue is small, so no full-text ranking); `category=none` selects uncategorised products.
- A21 — Orders API details: (a) idempotent creation stores the created order **id** under `(customer, scope, key)` and a replay returns the order's **current** detail (201), so `actions`/`serverTime` are never stale; only successful creations are stored — a failed request (e.g. `INSUFFICIENT_STOCK`) can be retried with the same key. The key is claimed first in the transaction, so parallel requests with one key create exactly one order. (b) `OrderDetail.emailNotification` holds the confirmation-email state (api.md had two `email` fields; `email` stays the address). (c) `GET /orders?status=` takes the UI tabs: `awaiting_payment` (= awaiting_payment + failed), `paid`, `refunds` (= refund_pending + refunded), `expired`; newest first, keyset on the time-ordered UUIDv7 id. (d) A malformed order id is 404 `ORDER_NOT_FOUND`, same as someone else's. (e) Quote stock warnings carry `requested` and `available`.
- A22 — Payments & email: a simulated **failed** payment is also refused at/after `expires_at` (same guard as success — the order is no longer payable). `failureReason` defaults to `card_declined`. A coupon consumed by another paid order makes this payment fail with `COUPON_ALREADY_USED` and rolls the whole payment back (no attempt recorded; the customer can re-order without it). Timeline gets `email_sent` / `email_failed`; intermediate retries show on the order's email card (`retrying`, attempts, last error) and as live events, not as timeline rows. Expiry job ids are `expire-<orderId>` (BullMQ 6 forbids `:`).
- A23 — Refunds: after the worker gives up (5 provider attempts, `refund_failed` → back to `paid`), the customer may request again; the single refund row per order is reset (`requested`, attempts 0) and a new job is queued (job id = outbox row id). The refund amount is the order total; customer counters stay unchanged (R-REF-2).
- A24 — Cart: client-side only (localStorage `fena.cart.<customerId>`), never a server resource. A line stores a display snapshot (name, ex-VAT price, stock-capped max); the authoritative numbers always come from `POST /orders/quote` (drawer) and the order itself. A stored cart that fails schema validation or is priced in a currency other than the customer's is discarded. The add button respects the order limits (20 distinct lines, 20 units per line — A18) and current stock (`remaining`), except for backorder products.
- A25 — Checkout keeps `CUSTOMER_NOT_FOUND` distinct from `EMAIL_MISMATCH` because the brief requires it (§7.1: "if a customer with the provided email address does not exist, the order cannot be created"). This is a known trade-off with R-AUTH-5 (login hides whether an email exists): a **signed-in** customer can probe whether other emails are registered. It is bounded by the per-IP edge limits; in production we would return one generic error for both cases.

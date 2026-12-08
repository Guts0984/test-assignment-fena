# Security tests

Adversarial tests run against the real Nest app with real Postgres and Redis (`compose.test.yaml`, supertest over HTTP). Each test uses its own source IPs (`X-Client-Ip` from `203.0.113.0/24`) and accounts, so tests don't interfere. Run them with `docker compose -f compose.test.yaml run --rm test pnpm test:int`.

## Auth and brute force (Block 5): `apps/api/test/auth.int.test.ts`, `apps/api/test/foundation.int.test.ts`

| Attack | Expected | Actual | Status |
|--------|----------|--------|--------|
| No / wrong `X-Internal-Token`, including on unknown routes | 401 before routing; no 404 existence leak | 401 | ✅ |
| Unauthenticated call to every non-public route (route-table sweep) | 401 | 401 | ✅ |
| Tampered session token (one character changed), garbage token, replay after logout | 401 | 401 | ✅ |
| Session token at rest | Only a SHA-256 of the token is stored in Redis, with a TTL | as expected | ✅ |
| Account enumeration: unknown email vs wrong password | Identical status and body; similar latency (dummy argon2) | identical, similar latency | ✅ |
| Argon2 CPU DoS with a very long password | 400 before hashing (max 200 chars) | 400 | ✅ |
| Mass assignment (`id`, `role`, `customerId` in the login body) | Ignored | ignored | ✅ |
| 6th guess for (email, IP) | 429 with `Retry-After` ≈ the window | 429, `Retry-After` 800–900 | ✅ |
| Correct password from the locked (email, IP) pair | Still 429 | 429 | ✅ |
| Attacker locking out a victim: same email from another IP | Victim signs in (lock is per pair, never by email alone) | 201 | ✅ |
| Other accounts from the attacker IP below the per-IP cap | Unaffected | 201 | ✅ |
| **Parallel burst of 20 guesses** | Exactly 5 evaluated (401), 15 × 429 | 5 / 15 after the fix (was 18 × 401, BUGS_FOUND #1) | ✅ fixed |
| Dodging the bucket with IPv4-mapped IPv6 (`::ffff:a.b.c.d`) | Same bucket as IPv4 | same bucket | ✅ |
| Credential stuffing: 30+ emails from one IP | IP locked for login; other IPs unaffected | as expected | ✅ |
| Missing or invalid `X-Client-Ip` from the BFF | 400 `VALIDATION_FAILED` (never falls back to a shared bucket) | 400 | ✅ |
| Limiter key growth | Every lockout key has a TTL | all keys have a TTL | ✅ |
| Spoofed `X-Forwarded-For` / `X-Real-IP` from the browser | nginx overwrites them; the BFF sends `X-Client-Ip` from `X-Real-IP` | covered in E2E (Block 17) | ⏳ |
| nginx `limit_req` on `/api/auth` under a burst | 429 JSON from nginx | covered in E2E (Block 17) | ⏳ |

## Catalogue & coupons (Block 6): `apps/api/test/catalog.int.test.ts`

| Attack | Expected | Actual | Status |
|--------|----------|--------|--------|
| SQL / LIKE wildcards in `search` (`%`, `_`, `' OR 1=1 --`, `\\`) | Matched literally, no extra rows | empty result, 200 | ✅ |
| Tampered or malformed pagination cursor, out-of-range `limit` | 400 `VALIDATION_FAILED`, never 500 | 400 | ✅ |
| Reading another customer's coupons | Only own coupons returned (`/me/coupons` takes no id) | own only | ✅ |
| Price-list leak (the other currency's price in the payload) | Only the customer-currency price is returned | as expected | ✅ |

## Orders (Block 7): `apps/api/test/orders.int.test.ts`

| Attack | Expected | Actual | Status |
|--------|----------|--------|--------|
| 10 parallel orders for the last 3 units | Exactly 3 × 201, 7 × 409, stock 0, 3 units sold | as expected | ✅ |
| Parallel orders locking the same products in opposite order | No deadlock (ids locked in ascending order) | 8 × 201 | ✅ |
| Same `Idempotency-Key` sent 6× in parallel | One order, every response has the same id | as expected | ✅ |
| Same key, different body | 422 `IDEMPOTENCY_KEY_REUSED` | 422 | ✅ |
| Reading another customer's order (valid, random and SQL-ish ids) | 404 `ORDER_NOT_FOUND`, never 403 | 404 | ✅ |
| Using another customer's coupon code | `COUPON_NOT_FOUND` (no existence leak) | 422 | ✅ |
| Ordering with another customer's email | `EMAIL_MISMATCH` | 422 | ✅ |
| Mass assignment (`totalMinor`, `paymentStatus`, `customerId` in the body) | Ignored; totals computed by the domain | ignored | ✅ |
| Partial order (one line out of stock) | Nothing reserved, no order | as expected | ✅ |

Mutation check: removing both stock guards (the domain shortfall check and the conditional `UPDATE`) made 3 tests fail; removing the idempotency-key claim made 3 tests fail. Removing only one stock guard does not fail any test, because the other guard still holds (defence in depth).

## Payments & email (Block 9): `apps/api/test/payments.int.test.ts`, `apps/worker/test/email.int.test.ts`

| Attack / failure | Expected | Actual | Status |
|--------|----------|--------|--------|
| 5 parallel successful payments for one order (different keys) | Exactly one 200, four 409, one attempt row | as expected | ✅ |
| Paying at/after `expires_at` before the expiry job ran | 409 `ORDER_EXPIRED` (checked in SQL too) | 409 | ✅ |
| Paying someone else's order | 404 | 404 | ✅ |
| Replaying the payment key / reusing it with another body | Same result, no second attempt / 422 | as expected | ✅ |
| SMTP failing (simulated) | Payment unaffected; retries recorded; `failed` after the last attempt | as expected | ✅ |
| Duplicate email job | One email (Message-ID = notification id, `sent` rows skipped) | one | ✅ |

Redis-down behaviour: login fails closed (500 → the BFF shows a generic error), because Redis holds both sessions and counters. Accepted for this scope.

## Mutation check

After the suite was green, each protection was disabled on purpose, and the matching tests had to fail. The code was then restored, and all 42 tests passed again.

| Mutation | Result |
|----------|--------|
| `LockoutService.acquire` always allows | 5 tests failed |
| `SessionGuard` lets everything through | route-table sweep failed |
| Login body validation removed (`@Body()` without schema) | long-password test failed |

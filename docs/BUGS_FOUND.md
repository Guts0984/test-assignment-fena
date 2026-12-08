# Bugs found by adversarial tests

Each row is a defect an attack test found before shipping. The failing test is kept as a regression test.

| # | Attack | Impact | Root cause | Fix | Test |
|---|--------|--------|------------|-----|------|
| 1 | 20 parallel wrong-password logins for one email from one IP | The 5-attempt lockout was bypassed: **18 of 20** guesses reached argon2 and returned 401, not 5 | Check-then-act: the lock was checked *before* verification and the failure counted *after* it (~50 ms of argon2), so every in-flight request saw "not locked" | Reserve an attempt slot atomically in one Lua script *before* verifying (`LockoutService.acquire`); success gives the slot back | `apps/api/test/auth.int.test.ts` › "cannot be bypassed with a parallel burst" |
| 2 | Route-table sweep for unauthenticated access (test-harness bug, not a product bug) | The sweep flagged Nest's `/v1{/*splat}` not-found catch-all (404) as an unprotected route | The sweep treated the router's wildcard catch-all entries as endpoints | The sweep skips wildcard entries; unknown paths are still blocked by the pre-routing internal-token middleware (foundation tests) | same file › "route table sweep" |

## Found by smoke tests against the running stack

| # | What we did | Impact | Root cause | Fix | Test |
|---|-------------|--------|------------|-----|------|
| 3 | Opened the orders list after placing a 1-item order | Every order showed **0 items** in `GET /v1/orders` (detail was right) | In the `itemCount` subquery Drizzle rendered `${orders.id}` as a bare `"id"`, which Postgres resolved to `order_items.id` | Subquery written with explicit table aliases | `apps/api/test/orders.int.test.ts` › "lists only my orders…" (list count = detail count) |
| 4 | Opened `/orders` in the web app | Page crashed: the API received a JavaScript error message as `?limit=` | `ORDERS_PAGE_SIZE` was exported from a `'use client'` module; on the server it is a client reference, not a number | Constant moved to a plain shared module (`features/orders/model/filters.ts`) | stack smoke (`/orders` renders) |
| 5 | Checkout with an email that belongs to no customer | No message was shown | The API answers `CUSTOMER_NOT_FOUND` (not `EMAIL_MISMATCH`) for unknown emails; the form didn't map it | Mapped to the email field | `checkout-model.test.ts` |
| 6 | Clicked "Undo" on the remove toast with the cart open | The click closed the cart drawer | The toast lives outside the modal sheet, so it counted as an outside click | Sheet ignores interactions inside the toaster | `product-card.test.tsx` › add/remove/undo |
| 7 | Ran the Playwright suite against `http://nginx` (plain HTTP, not localhost) | Every checkout, payment and refund click failed silently; nothing was sent | `crypto.randomUUID()` (idempotency keys) exists only in secure contexts (HTTPS/localhost) | UUID v4 built from `crypto.getRandomValues` (`shared/lib/idempotency.ts`) | `idempotency.test.ts` (removes `randomUUID`) + E2E journeys |
| 8 | axe WCAG 2.1 AA scan of login, catalogue, order and orders pages | White-on-terracotta buttons at 3.8:1; status badge text and avatar initials under 4.5:1; tabs pointed `aria-controls` at missing panels; `<dl>` held a separator `div` | Colours picked by eye; tab panels never rendered | Primary `oklch(0.55 …)` (5.1:1); "ink" text tokens per status colour (≥ 4.5:1 on white and tinted badges); active tab panel wraps the results; border instead of separator | `apps/e2e/tests/mobile-and-a11y.spec.ts` › axe scan |

## Found by an independent audit (commit d09c2f7)

A separate review run against its own copy of the stack. Fixed:

| # | Finding | Root cause | Fix | Test |
|---|---------|------------|-----|------|
| 9 | NUL byte in a product id, coupon code, search or cursor → **500** (and the SQL with its parameters in the log) | Schemas accepted U+0000; Postgres rejects it (SQLSTATE 22021), which fell through to the generic 500 | Shared `inputText()` rejects control characters at the boundary; the API maps 22021/22P02/22P05 to 400; database errors log SQLSTATE + message only | `packages/api-schema/src/text.test.ts`, `apps/api/test/catalog.int.test.ts` |
| 10 | A coupon used by another order meanwhile → payment said "try again", which can never work | `COUPON_ALREADY_USED` was missing from the simulator's error copy | Guidance to place a new order without the coupon, with a link to the shop (R-CPN-5) | `payment-simulator.test.tsx` |
| 11 | Open redirect via `/login?next=/\evil.example` | `safeNextPath` only rejected `//`; browsers read `\` as `/` | Reject backslashes and control characters, then require the path to resolve to our own origin | `auth-routing.test.ts` |
| 12 | Live page stayed stale after the SSE connection dropped | Events published while offline are never replayed | After a reconnect, re-read orders and lists | covered by E2E live journey; code in `use-order-events.ts` |
| 13 | Page routes had no rate limit (only `/api/`) | nginx `location /` had no `limit_req` | Same per-IP budget as the BFF | nginx config |
| 14 | BFF fell back to `127.0.0.1` when `X-Real-IP` was missing → one shared lockout bucket | Convenience fallback for local dev | No fallback: the IP is omitted and the API refuses the request | `bff.test.ts` |
| 15 | Refund provider could refund twice after a crash between the provider call and the commit | Provider call had no idempotency key | Key = refund id + request time, honoured by the provider stub like a real PSP | — |
| 16 | Smaller items | nginx 400/413 as HTML; security headers dropped in some locations; no CSP; logout via a cross-site GET link; a 503 while a replica stops; timeout copy said "not placed"; flaky web unit suite | JSON errors, headers repeated, production CSP, the expired route only clears a really-expired session, `proxy_next_upstream` for idempotent requests, corrected copy, longer timeouts and toast cleanup | — |

Accepted and documented instead of fixed: at-least-once email edge cases (L1/L2), the checkout email oracle required by the brief (A25), fixed compose image/volume names (README §6).

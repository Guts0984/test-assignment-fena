---
name: testing
description: How to write and run tests in the Fena orders monorepo — Vitest (unit, component, integration against real Postgres/Redis) and Playwright (E2E against the full docker stack). Use whenever adding or changing behaviour, fixing a bug, or finishing a PLAN.md block.
---

# Testing — Vitest ^5 + Playwright ^1.65

Goal: **few, sharp tests that prove business rules and failure handling**, not coverage numbers. A test earns its place if a plausible bug would make it fail.

## 1. Test pyramid & where tests live

| Layer       | Tool                       | Location                                                                                  | Runs against                                              | Speed |
| ----------- | -------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----- |
| Unit        | Vitest                     | `packages/*/src/**/*.test.ts`, `apps/web/src/**/model/*.test.ts`                          | pure functions                                            | ms    |
| Component   | Vitest + RTL + MSW (jsdom) | `apps/web/src/**/ui/*.test.tsx`                                          | rendered component, mocked HTTP                           | ms    |
| BFF         | Vitest (node) + MSW (node) | `apps/web/src/_app/api-routes/*.test.ts`                  | Route Handlers called with `Request`; Orders API mocked   | ms    |
| Integration | Vitest (node)              | `apps/api/test/**/*.int.test.ts`, `apps/worker/test/**/*.int.test.ts`, `packages/db/test` | **real** Postgres 18 + Redis 8 (compose.test.yaml, tmpfs) | s     |
| E2E         | Playwright                 | `apps/e2e/tests/*.spec.ts`                                                                | full compose stack via nginx :8080 + Mailpit API          | s–min |

Rule of thumb: business rule → unit; HTTP contract, SQL, concurrency, queues → integration; user journey & cross-service behaviour (expiry, email, SSE, rate limit) → E2E. Don't re-test in E2E what integration already proves — E2E covers journeys.

## 2. Commands

```bash
docker compose -f compose.test.yaml run --rm test pnpm test          # unit + component (all workspaces)
docker compose -f compose.test.yaml run --rm test pnpm test:int      # integration
docker compose -f compose.yaml -f compose.e2e.yaml up -d --build --wait && \
docker compose -f compose.yaml -f compose.e2e.yaml --profile e2e run --rm e2e   # Playwright (image installs browsers matching the lockfile)
docker compose -f compose.yaml -f compose.e2e.yaml down -v                      # reset (fresh seed next run)
docker compose run --rm toolbox pnpm --filter @fena/domain test --watch   # fast TDD loop (still in Docker)
```

`compose.test.yaml` sets `PAYMENT_TTL_SECONDS=8`, `EMAIL_FAILURE_RATE=0` for integration tests. `compose.e2e.yaml` is its own Compose project (`fena-e2e`, own volumes, no published ports — runs beside the dev stack) with `PAYMENT_TTL_SECONDS=30` (enough for a UI journey on a cold, slow CI runner), `EMAIL_FAILURE_RATE=0`, `APP_ORIGIN=http://nginx`, and mounts `infra/nginx/trusted-proxy.e2e.conf` so each browser context can present its own client IP via `X-Forwarded-For`.

## 3. Rules for every test

1. **Name = behaviour + rule id**: `it('discounts only furniture lines for a furniture coupon [R-CPN-3]')`.
2. **Arrange-Act-Assert**, one behaviour per test, no logic (no loops/ifs) in test bodies — use `it.each` tables instead.
3. **Deterministic**: inject `clock` and `ids`; never `Date.now()`, `Math.random()`, real timers or `setTimeout` sleeps. Vitest fake timers only for UI countdowns. Playwright: `expect.poll` / web-first assertions, **never `waitForTimeout`**.
4. **Builders, not fixtures blobs**: `aCustomer({ deliveryCountry: 'IE' })`, `aProduct({ priceGbpMinor: 1999 })`, `anOrderInput()` in `packages/domain/test/builders.ts` & `packages/db/test/factories.ts` (insert helpers). Override only what the test cares about.
5. **Assert on exact values for money** (`toBe(76800)`), on error **codes** (not messages), and on DB state after the act (re-read the row).
6. **Isolation**: integration tests get a fresh DB cloned from template per file (`createTestDb()` in global setup) and a unique Redis key prefix / DB index per worker. No shared mutable state between tests. No ordering dependence.
7. **Test the failure paths as carefully as the happy path** — most business value here is in rejections, races and retries.
8. **No snapshot tests** except tiny, stable serialisations (e.g. email subject). Never snapshot whole components.
9. Mocks: mock only **process boundaries** (SMTP transport, PSP stub, HTTP in component tests via MSW). Never mock the DB, Redis, or our own domain functions in integration tests.
10. A bug fix starts with a failing test reproducing it.

## 4. Unit tests — what must exist (packages/domain)

- `money`: `roundHalfUp` table incl. .5 boundaries and large values.
- `vat`: GB 2000 bp, IE 2300 bp; exhaustive over `DeliveryCountry`.
- `pricing`: worked example from business-rules §7 (exact numbers); IE rounding (1999 → VAT 460); null-category coupon applies to all; category coupon only matching lines; no matching line → `COUPON_NOT_APPLICABLE`; expired/used coupon errors; unpriced product → `PRODUCT_NOT_AVAILABLE_IN_CURRENCY`; duplicate lines merged; qty bounds.
- **Invariants** with `it.each` over generated cases (faker with fixed seed): `total === subtotal - discount + vat`, all integers ≥ 0, `discount <= subtotal`.
- `order-state`: full transition table — every allowed transition ok, **every other (state, event) pair rejected** (generate the cartesian product, assert against the allow-list).
- `availability`: thresholds 0/1/4/5, backorder flag.

```ts
it.each([
  { pct: 20, net: 50000, expected: 10000 },
  { pct: 15, net: 1999, expected: 300 }, // 299.85 → 300
  { pct: 10, net: 5, expected: 1 }, // 0.5 → 1 (half-up)
])('discount $pct% of $net = $expected [R-CALC-1]', ({ pct, net, expected }) => {
  expect(lineDiscount(net, pct)).toBe(expected);
});
```

## 5. Integration tests — what must exist

Setup: `apps/api/test/setup.ts` boots the real Nest app (`Test.createTestingModule({ imports: [AppModule] }).overrideProvider(ClockService).useValue(fakeClock)…` → `app.init()` with the same `main.ts` configuration via a shared `configureApp(app)` function) and drives it with `supertest(app.getHttpServer())`. Override only `ClockService`, `IdService`, `MailTransportService`. Helper `loginAs(app, 'alice@example.com', { ip })` returns the session token; requests carry `X-Internal-Token`, `Authorization: Session <token>` and `X-Client-Ip` (that's how tests simulate different client IPs).

**Auth / abuse (adversarial)**

- 5 wrong passwords for victim from IP A → 6th from A gets 429 `TOO_MANY_ATTEMPTS` + `Retry-After`; **correct password from A is still rejected while locked**; victim from IP B logs in fine [R-AUTH-3].
- Per-IP cap across many emails [R-AUTH-4]; success resets pair counter [R-AUTH-5].
- Unknown email vs wrong password → identical status/body [R-AUTH-5].
- Missing/wrong `X-Internal-Token` → 401 on every route except health (the API refuses direct calls).
- Missing/invalid `X-Client-Ip` on login → 400 (never falls back to a shared key).
- No session / tampered token → 401.

**Orders**

- Create: totals equal the domain function's output; stock decremented; events + outbox row written in the same tx.
- Each 4xx code in `docs/api.md` for `POST /orders` has a test.
- **Concurrency**: `Promise.all` of 10 orders for a product with stock 3 → exactly 3 × 201, 7 × 409, final stock 0. Backorder product: all succeed, stock negative.
- Idempotency: same key twice → same order id, one row; same key + different body → 422.
- Visibility: Bob's session on Alice's order → 404.

**Payments & expiry**

- failure → failed → success → paid; coupon `used_at` set; counters incremented.
- Pay after `expires_at` (advance injected clock) → `ORDER_EXPIRED` even if no job ran.
- **Race**: run `expireOrder` and `payOrder` concurrently N times → each order ends in exactly one terminal state, never both; stock consistent.
- Coupon used by order A's payment → order B (same coupon, created earlier) payment → `COUPON_ALREADY_USED`.
- Payment succeeds while SMTP transport throws → 200, `email_notifications.status = queued`.

**Worker**

- Relay: two relays concurrently on the same pending rows → each outbox row enqueued once (assert BullMQ job count by id).
- `expireOrder` twice → second is no-op; stock released once.
- Sweeper expires an overdue order that has no delayed job.
- Email handler: transport fails k times then succeeds → status `sent`, attempts k+1, one `email_sent` event; fails `attempts` times → `failed` + `email_failed` event.
- Refund: `paid → refund_pending → refunded`, stock restored, coupon still used; refund twice → 409.
- SSE fan-out: event published by worker reaches a subscriber on a second API app instance.

Worker tests: `Test.createTestingModule({ imports: [WorkerModule] })` with a unique BullMQ `prefix` per file; call services directly (`expiryService.expire(id)`) for logic, and run the real processor only for retry/backoff tests (backoff 10 ms via config).

## 6. BFF tests (apps/web route handlers)

- Call the exported `GET`/`POST` with `new Request('http://localhost/api/...', { headers, body })`; mock the Orders API with MSW node handlers typed by contracts.
- Must exist: login sets `fena_sid` (HttpOnly, SameSite=Lax) and the response body has **no token**; logout clears it; every upstream call carries internal token, `Authorization: Session`, `X-Client-Ip` from `x-real-ip`, `X-Request-Id`, and forwards `Idempotency-Key`; mutation with foreign `Origin` → 403 `CSRF_REJECTED`; upstream 401 → 401 + cookie cleared; upstream unreachable → 503 `UPSTREAM_UNAVAILABLE` without internal details; upstream response failing the contract schema → 502/503 (never pass unvalidated data); SSE route streams chunks and aborts upstream when the client disconnects.
- Server-only guard: server-only code is exported only from `index.server.ts`, and those modules start with `import 'server-only'` (a client import fails the build).

## 7. Component tests (apps/web)

- Two setup files in `apps/web/test`: `setup.ts` (every test: the shared MSW `server`, unmocked requests fail, `server-only` mocked) and `dom-setup.tsx` (component tests: jsdom shims, `next/navigation` mock, cleanup, `renderWithProviders()` = QueryClient with `retry: false` + TooltipProvider).
- Mock HTTP per test with `server.use(http.get(...))` from `@test/setup`; build response bodies with the api-schema types so mocks can't drift from the API.
- Query by role/label (`getByRole('button', { name: /simulate successful payment/i })`), interact with `user-event`, never query by class or test-id unless no accessible name exists.
- Must exist: login lockout countdown & disabled submit; coupon picker shows reasons (expired / used / not applicable); payment simulator action matrix per status (`it.each` over statuses → visible buttons); checkout maps `EMAIL_MISMATCH` under the email field; cart reducer + storage recovery from corrupt JSON.

## 8. E2E (Playwright) — apps/e2e

Suite = **10 journeys** (lean by design; see `apps/e2e/tests`). Every test context gets a unique `X-Forwarded-For` IP (`support/fixtures.ts`) so per-IP limits never couple tests. Config: `baseURL: http://nginx:80` (the e2e runner is a container on the compose network); `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, `retries: process.env.CI ? 1 : 0`, projects: `chromium-desktop` (1280×800) and `mobile` (Pixel 7) for the core journey. Auth via `storageState` per seeded user created in `global-setup.ts` through the real login form once.

Helpers (`apps/e2e/support/`): `mailpit.ts` (`GET /api/v1/search?query=to:"…"`, `DELETE /api/v1/messages` in `beforeEach`), `api.ts` (reset/seed via `docker compose run migrate` env `SEED_RESET=true` in global setup), page objects only for checkout and order detail (keep them thin).

Scenarios (each independent, own customer where state matters):

1. **Happy path** — Alice: filter Furniture, add sofa + headphones, apply FURN20 → summary shows £768.00 → place order → simulate success → status Paid → timeline shows email sent → Mailpit has exactly 1 email to alice@ containing "FN-" and "£768.00".
2. **Fail then succeed** — failed reason visible, retry succeeds.
3. **Expiry without browser** — create order, **close the page**, wait (`expect.poll` on API via a fresh context) until `expired` (TTL 8 s), stock restored.
4. **Refund** — paid order → refund dialog → Refund pending → Refunded; refund email in Mailpit.
5. **Email retry visibility** — set worker test hook `FORCE_EMAIL_FAILURES=2` → timeline shows retrying then sent; payment status Paid immediately.
6. **Coupon rules in UI** — Liam (EUR, IE): ELEC15 disabled with "No electronics items" when cart only has furniture; enabling after adding headphones; EUR formatting & VAT 23%.
7. **Unpriced & out-of-stock** — EUR user sees "Not available in EUR" disabled; "Out of stock" disabled; backorder addable.
8. **Brute force isolation** — two browser contexts with different client IPs. `compose.test.yaml` mounts `infra/nginx/nginx.e2e.conf`, where `set_real_ip_from` trusts the e2e runner's network (as a real upstream LB would) so each context sets `extraHTTPHeaders: { 'X-Forwarded-For': '203.0.113.10' }` / `'198.51.100.20'`. The production nginx.conf never trusts client-supplied XFF. Context A spams wrong passwords → locked message with countdown; context B logs in as the same user successfully; a burst on A also gets nginx 429 `RATE_LIMITED`.
9. **Access control** — Bob opens Alice's order URL → Not found page. Also: the browser can't reach the Orders API (`request.get('http://localhost:8080/v1/health')` → 404 from Next; port 3001/8081 not published).
10. **Live update** — two tabs on order detail; pay in tab 1 → tab 2 updates without reload.
11. **Mobile smoke** — journey 1 on Pixel 7 project (cart drawer from bottom, summary accordion).

As implemented (10 tests, the agreed cap): 1, 2+10 merged (fail → retry while a second tab follows over SSE), 3, 4, 6, 7, 8, 9, 11, plus an **axe WCAG 2.1 AA scan** of login, catalogue, order detail and orders list. Scenario 5 (email retry visibility) is not an E2E test: retries and the final failure are proven in the worker integration tests, and the order page shows the email state and attempts.

## 9. Checklist before finishing a block

- [ ] New rule → unit test with rule id.
- [ ] New endpoint/error code → integration test for happy path + each error code; new BFF route → BFF test (headers forwarded, errors mapped).
- [ ] Anything concurrent or async → race/idempotency test.
- [ ] New screen/state → component test for the decision logic; journey covered in E2E list (add if missing).
- [ ] No `.only`, no `skip` without linked TODO in PLAN.md, no sleeps, no real time.
- [ ] Tests pass twice in a row (`vitest --sequence.shuffle` for new suites). E2E consumes single-use seed data (e.g. FURN20), so "twice" means two full runs each on a fresh stack (`down -v` → `up` → run), not `--repeat-each`.

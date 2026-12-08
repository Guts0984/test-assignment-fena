# Fena — Orders module

The Orders module of a GB/IE e-commerce app. Customers browse products, place an order with an optional coupon, have 10 minutes to pay, get a confirmation email, and can request a refund. Unpaid orders expire on their own and release stock. Everything runs in Docker:

- **Web:** Next.js 16, the UI plus a backend-for-frontend (**BFF**).
- **Orders API:** an internal NestJS service, run as **two replicas**.
- **Worker:** NestJS with BullMQ jobs.
- **Data and infrastructure:** PostgreSQL 18, Redis 8, nginx, and Mailpit as the demo inbox.

Repository: <https://github.com/Guts0984/test-assignment-fena>

## Contents

1. [Quick start](#1-quick-start)
2. [Architecture](#2-architecture)
3. [Key decisions](#3-key-decisions)
4. [Business assumptions](#4-business-assumptions)
5. [Testing](#5-testing)
6. [Known limitations](#6-known-limitations)
7. [Production readiness](#7-production-readiness)
8. [AI-assisted development](#8-ai-assisted-development)
9. [Deliverables checklist](#9-deliverables-checklist-brief-8)

---

## 1. Quick start

You need Docker Desktop (Compose v2.24 or later) and `git`. **You don't need Node.js on the host**: every Node or pnpm command runs in a container.

```bash
git clone https://github.com/Guts0984/test-assignment-fena.git && cd test-assignment-fena
cp .env.example .env
docker compose up --build        # first build takes a few minutes
```

| URL | What |
|---|---|
| <http://localhost:8080> | The shop: UI and BFF behind nginx |
| <http://localhost:8025> | Mailpit inbox for confirmation and refund emails |

On startup the `migrate` service applies the migrations and seeds the demo data: 8 customers, 20 products and their coupons. The seed is idempotent, so restarting doesn't duplicate anything. To start over from clean data, run `docker compose down -v && docker compose up --build`.

**Demo accounts.** Every account's password is `Password123!`. The login page also lists them, and clicking one fills in the form.

| Email | Delivery / currency | Coupons |
|---|---|---|
| `alice@example.com` | 🇬🇧 GB / GBP | FURN20 (20% off furniture), WELCOME10, OLD15 (expired) |
| `liam@example.ie` | 🇮🇪 IE / EUR | ELEC15 (electronics), IRL5 |
| `sophie@example.com` | 🇬🇧 GB / EUR | SAVE25 |
| `ciara@example.ie` | 🇮🇪 IE / GBP | none |
| `niamh@example.ie` | 🇮🇪 IE / EUR | FURN50, ELEC10 |
| `oliver@example.com`, `james@example.com`, `emma@example.ie` | mixed | see `packages/db/src/seed/data.ts` |

**A 3-minute tour:**
1. **Shop.** Sign in as Alice. Filter by **Furniture**, add the *Oak Frame Sofa*, then switch to Electronics and add 2× *Studio Headphones*. Some products are disabled with a reason: out of stock, or not sold in your currency.
2. **Checkout.** Pick **FURN20**. The summary is priced by the server: £500 sofa −20% + £240 headphones, plus 20% VAT = **£768.00**. Liam (EUR) sees ELEC15 disabled with "No electronics items in your cart" until headphones are in his cart.
3. **Pay.** On the order page, use the **payment sandbox**. Try *Simulate failure* with a reason first, then *Simulate successful payment*. The confirmation email shows up in Mailpit. By default 30% of sends fail on purpose, so you can watch the retries on the email card.
4. **Refund** a paid order. The status goes to *Refund pending*, then *Refunded* a moment later, pushed live (the green dot in the header shows the live connection).
5. **Expiry.** Leave an order unpaid and close the tab. The worker expires it after 10 minutes and returns the stock. For a quick demo, set `PAYMENT_TTL_SECONDS=60` in `.env` and run `docker compose up -d`.
6. **Brute force.** Five wrong passwords lock that email **from that IP** for 15 minutes. The same account still signs in from another device.

**Development commands** (all in Docker):

```bash
docker compose run --rm toolbox pnpm install                           # deps live in a Docker volume
docker compose -f compose.yaml -f compose.dev.yaml watch               # hot reload (Compose Watch)
docker compose run --rm toolbox sh -c "pnpm lint && pnpm typecheck"    # static checks
docker compose -f compose.test.yaml run --rm test pnpm test            # unit + component
docker compose -f compose.test.yaml run --rm test pnpm test:int        # integration (real Postgres/Redis on tmpfs)
docker compose -f compose.yaml -f compose.e2e.yaml up -d --build --wait            # E2E stack (separate project)
docker compose -f compose.yaml -f compose.e2e.yaml --profile e2e run --rm e2e     # Playwright
```

> **Editor note:** packages live in a Docker volume, so VS Code on the host can't resolve them and shows import errors. Lint, typecheck and tests in Docker and CI are the source of truth. To get a clean editor, use *Dev Containers → Attach to Running Container* on the `toolbox` container.

## 2. Architecture

### Production target

```mermaid
flowchart LR
  user([Browser])
  subgraph Edge
    cdn[CDN / WAF]
    lb[Load balancer + TLS<br/>nginx / ALB]
  end
  subgraph App[Kubernetes / ECS]
    web[Next.js ×N<br/>UI + BFF]
    api[Orders API ×N<br/>NestJS, stateless]
    worker[Worker ×M<br/>BullMQ processors]
  end
  subgraph Data
    pg[(PostgreSQL<br/>primary + replica)]
    redis[(Redis<br/>queues · sessions · limits · pub/sub)]
  end
  subgraph External
    psp[Payment provider]
    esp[Email provider]
  end
  obs[[Logs · metrics · traces · alerts]]

  user --> cdn --> lb -- "/, /api/*" --> web
  web -- "internal HTTP /v1<br/>X-Internal-Token · Session · X-Client-Ip" --> api
  api -- "SQL: state + outbox in one tx" --> pg
  api -- "sessions, lockout, SSE subscribe" --> redis
  worker -- "outbox relay (SKIP LOCKED)" --> pg
  worker -- "expiry · email · refund jobs; publish order.updated" --> redis
  worker --> esp
  worker --> psp
  psp -. webhooks .-> lb
  web & api & worker -.-> obs
```

| Component | Responsibility |
|---|---|
| nginx (edge) | The only public entry point. Applies per-IP rate limits (strict on login), sets the request id, overwrites the client IP, passes SSE through, and adds security headers. A second, internal listener load-balances web → the API replicas. |
| Next.js (UI + **BFF**) | Server-rendered pages plus `/api/*` route handlers. It keeps the session token in an **httpOnly cookie**, so the browser never sees it. It checks CSRF (Origin), forwards the client IP and request id, builds screen-shaped view models, and proxies the live stream. **The browser never talks to the Orders API.** |
| Orders API (internal) | All business operations: login and lockout, catalogue, quotes, orders, payments, refund requests, and the live stream. Writes the state change and its **outbox** row in one transaction. Never does slow I/O inside a request. |
| Worker | Relays the outbox to BullMQ, expires orders on time (delayed job plus a sweeper as a safety net), sends email with retries (jobs that fail every attempt are kept for a retry script), processes refunds, and cleans up old idempotency keys. |
| PostgreSQL | Source of truth: constraints, row locks for stock and coupons, the outbox. |
| Redis | BullMQ queues, sessions, lockout counters, pub/sub for live updates. |

**Local topology:** `docker compose` runs the same services. The API runs as two replicas behind nginx's internal listener, which shows it is stateless; live events reach a browser connected to either copy through Redis pub/sub. Only nginx (:8080) and the Mailpit UI (:8025) are published on the host. More flows and diagrams are in [`docs/architecture.md`](docs/architecture.md).

### Implemented, simulated, or needed for production

| Area | Here | Before production |
|---|---|---|
| Edge, load balancing, rate limits | **Implemented**: nginx with per-IP limits and 2 API replicas | Managed LB + WAF/CDN, TLS, distributed edge limits |
| BFF ↔ API trust | **Implemented**: private network + `X-Internal-Token` | mTLS or workload-identity tokens |
| Orders, stock, coupons, VAT, expiry, outbox, idempotency | **Implemented** | as is |
| Queues and scheduling | **Implemented**: Redis + BullMQ, job schedulers, failed-email retry script | Managed HA Redis (or SQS), queue-depth and failed-job alerts |
| Live updates | **Implemented**: SSE via Redis pub/sub, proxied by the BFF | Dedicated realtime gateway at large scale |
| Payments and refunds | **Simulated**: the customer picks the outcome; the refund provider is a stub with retries | A real payment provider with signed webhooks and a reconciliation job |
| Email | **Simulated**: Mailpit with failure injection | SES/Postmark, bounce and complaint webhooks |
| Authentication | **Simulated**: demo password login with (email, IP) lockout | A real identity provider (OIDC), MFA, CAPTCHA after repeated failures |
| Config and secrets | `.env` | Secret manager, per-environment config |
| Observability | Structured pino JSON logs with request id, health endpoints | OpenTelemetry traces, metrics, dashboards, alerts |
| Database | Single Postgres container | Managed Postgres, point-in-time recovery, replica, migration pipeline |

## 3. Key decisions

- **Next.js as the BFF; the Orders API is internal-only.** Tokens and secrets stay on the server, the browser gets screen-shaped data from the same origin, and the API never deals with cookies or CORS (A15).
- **Pure domain package.** Pricing, VAT, coupon eligibility, the order state machine, and money rounding (integer minor units, half-up per line) live in `packages/domain` as pure, table-tested functions. The API, the checkout preview and the order all use the **same** `priceOrder`, so the totals shown are the totals charged.
- **Correctness under concurrency, enforced by the database:**
  - Stock is reserved with **conditional SQL updates under row locks**, taken in product-id order to avoid deadlocks.
  - Status changes are conditional `UPDATE … WHERE status = expected`.
  - A coupon is consumed atomically on payment.
  - Integration tests prove there is no oversell, double spend or deadlock: 10 parallel orders compete for 3 units, and requests with the same idempotency key run in parallel.
- **Transactional outbox.** Every side effect (email, expiry, refund) is written in the same transaction as the state change, and the worker relays it. A crash can't lose an email or leave an order that never expires. Worker handlers are idempotent.
- **Idempotency keys** on order creation, payment and refund. A double click or a network retry creates one order or charge. The key is claimed first, inside the transaction.
- **Expiry that doesn't depend on the browser.** A delayed BullMQ job is backed by a periodic sweeper, and the deadline is enforced in SQL as well. A payment exactly at the deadline loses (A16).
- **Brute-force protection keyed on (email, IP),** never on email alone, so an attacker can't lock out the real owner. An atomic Redis Lua script reserves each attempt before argon2 runs, so parallel bursts can't get extra guesses (BUGS_FOUND #1). nginx adds a per-IP edge limit in front.
- **Live updates over SSE** through Redis pub/sub: one subscription per API instance fanned out per customer, then proxied by the BFF. This is simpler than WebSockets for one-way updates and works with any number of replicas.
- **Classic NestJS in the apps, functional TypeScript elsewhere** (`Result` types, no mutation, lint-enforced). Each style is used where it fits best.
- **Docker-only toolchain.** Fresh clone → `docker compose up --build` works on any OS without Node on the host. Version ranges plus a committed lockfile keep it reproducible (`PLAN.md §3`).

## 4. Business assumptions

Every gap in the brief is filled with an explicit, logged rule: the full list (A1–A25, with rule ids `R-…`) is in [`docs/business-rules.md`](docs/business-rules.md). The ones that shape behaviour most:

- **Login.** Customers sign in with a demo password (the brief scopes "my orders"). The checkout email must match the signed-in customer. An unknown email gives `CUSTOMER_NOT_FOUND`, someone else's gives `EMAIL_MISMATCH` (A1, A2).
- **Country and currency** come from the customer profile; the customer can't choose them. VAT is GB 20% and IE 23% (A3, A14).
- **Stock** is reserved when the order is created and released on expiry or refund. Backorder products may go below zero (A4, A5).
- **Coupons.** One per order, single-use, consumed **on payment**, not restored on refund. A category coupon discounts only matching lines. Discounts apply before VAT (A6–A8, A17).
- **Payments.** A failed payment can be retried until the order expires. `completedOrdersCount` increases on payment and `abandonedOrdersCount` on expiry; refunds change neither (A9–A11, A22).
- **Limits.** At most 20 distinct products, 1–20 units each (A12, A18).
- **Unpriced products** are visible but can't be bought (A13).
- **Refunds** are full refunds only. If the provider fails 5 times, the order returns to *paid* and the customer can try again (A23).
- **The cart** is client-side, stored per customer in `localStorage`. The server always re-prices it (A24).

## 5. Testing

The goal is **few, sharp tests that would catch a plausible bug**, not a coverage number ([testing skill](.claude/skills/testing/SKILL.md)).

| Layer | Count | What it proves |
|---|---|---|
| Domain unit (Vitest) | 469 cases, mostly tables | Rounding and VAT, the worked pricing example, coupon precedence, every allowed and forbidden status transition, expiry boundaries |
| Web unit and component (Vitest, RTL, MSW) | 44 | Cart reducer and storage, availability and coupon-reason logic, error mapping, which actions each order status allows, timeline, BFF route handlers (cookie never in the body, idempotency key forwarded, 401 clears the cookie) and the proxy (auth redirects, CSRF) |
| Integration (Vitest, **real** Postgres and Redis) | 146 | The HTTP contracts and every error code; races (no oversell, parallel idempotent requests, lockout bursts); outbox → worker → email retries and refunds; SSE across two API instances; attack tests ([`docs/SECURITY-TESTS.md`](docs/SECURITY-TESTS.md)) |
| End-to-end (Playwright vs the full Docker stack) | **10 journeys** | Happy path with FURN20 → pay → email in Mailpit; fail → retry with a second tab updating live; expiry with no browser open (stock restored); refund → live *Refunded* + refund email; EUR/IE coupon and VAT rules; unpriced, out-of-stock and backorder products; lockout per (email, IP); another customer's order → not found, and the API unreachable from the browser; mobile journey (Pixel 7); **axe WCAG 2.1 AA** scan of four key screens |

Bugs found by the tests are logged with root cause and regression test in [`docs/BUGS_FOUND.md`](docs/BUGS_FOUND.md). Examples: the lockout race, list item counts of 0, and an idempotency key generator that broke on plain-HTTP hosts. CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit, integration and E2E. A single `ci-gate` check guards `main`.

## 6. Known limitations

- **Authentication** is a demo password login: no sign-up, password reset or MFA. Sessions are opaque tokens in Redis, valid for 7 days.
- **Payments and refunds** are simulated (the customer picks the outcome), so there are no webhooks or reconciliation. **Email** goes to Mailpit.
- **VAT rates** are constants for two countries. Production needs a tax table with effective dates.
- **The cart** lives on one device (`localStorage`), not on the server.
- **The header** has no search or command palette; search is on the Shop page. Accessibility is checked with axe (WCAG 2.1 AA) on four screens, but there's no full manual audit or Lighthouse CI.
- **The E2E suite needs a freshly seeded stack**, because seed coupons are single-use. CI always starts one; locally, run `down -v` before a second run.
- **No admin back office.** Failed emails are resent with a worker script (`emails:retry`).
- **Intermediate email retries** appear on the order's email card and as live events, not as timeline rows (A22).
- **Email is at-least-once.** If SMTP accepts a message but the database write that marks it sent then fails, the retry sends it again (Mailpit doesn't deduplicate by Message-ID; real providers dedupe with an idempotency key). A notification whose *last* attempt fails before sending (e.g. the database is down) stays `retrying` instead of `failed`. Production needs a sweeper for stuck notifications.
- **Checkout can reveal registered emails** to a signed-in user (`CUSTOMER_NOT_FOUND` vs `EMAIL_MISMATCH`). The brief requires the distinct error; the trade-off is logged as A25.
- **Compose image and volume names are fixed** (`fena-*:local`, `fena_node_modules`). A second checkout of the repo on the same machine shares them.

## 7. Production readiness

What I'd add before real traffic, roughly in order:

1. **Real integrations:** an OIDC identity provider (MFA, CAPTCHA after repeated failures); a payment provider using payment intents with **signed webhooks**, idempotent webhook handling and a nightly reconciliation job; SES or Postmark with bounce handling.
2. **Edge and security:**
   - TLS everywhere, HSTS and `Secure` cookies.
   - A WAF/CDN, with rate limits enforced at the distributed edge.
   - mTLS or workload identity between the BFF and the API, instead of a shared token.
   - A CSP header, dependency and image scanning, and secrets in a secret manager.
3. **Data:**
   - Managed Postgres with point-in-time recovery, backups and a read replica.
   - Migrations as a gated pipeline step (expand/contract).
   - Partitioning or archiving for `order_events` and the outbox.
   - Highly available Redis with persistence, or SQS for the queues.
4. **Operations:** OpenTelemetry traces across web → API → worker. Metrics and alerts on queue depth, failed jobs, expiry lag, outbox age, 5xx and p95 latency, and lockout spikes. Runbooks for failed emails and stuck refunds.
5. **Delivery:**
   - Container images built once and promoted dev → staging → prod; staging runs the E2E suite.
   - Blue/green or canary releases.
   - Autoscaling: API on CPU and latency, worker on queue depth.
   - Readiness and liveness probes (health endpoints already exist).
6. **Product gaps:** partial refunds, refund windows, an admin console (orders, refunds, failed jobs), GDPR data export and deletion, localisation.

## 8. AI-assisted development

This project was built with **Claude Code** as a pair programmer.
- **I owned:** the plan (`PLAN.md`), the rules (`CLAUDE.md`, `.claude/skills/`), how the business rules were read, and every merge.
- **The AI did:** most of the implementation, many of the checks, and it raised the questions I decided.

Each block was verified in Docker (lint, typecheck, tests, and a smoke test on the real stack) before it shipped.

How it helped with planning, research, implementation and review, plus representative prompts and excerpts, is in [`docs/ai-usage/README.md`](docs/ai-usage/README.md). Highlights:
- **Attack tests** found a lockout race: 18 of 20 parallel guesses got through.
- **Real-stack runs** found an insecure-context crash in checkout and a colour-contrast failure.
- **A deliberate correction** of the test strategy kept the suites lean.

## 9. Deliverables checklist (brief §8)

- [x] **8.1 Source code:** this repository; small conventional commits, one PR per block.
- [x] **8.2 Setup:** [Quick start](#1-quick-start): Docker only, seeded demo data, demo accounts.
- [x] **8.3 Architecture diagram:** [§2](#2-architecture), with the implemented / simulated / needed-for-production table.
- [x] **8.4 Decisions and assumptions:** [§3](#3-key-decisions), [§4](#4-business-assumptions), [§6 limitations](#6-known-limitations).
- [x] **8.5 Automated tests:** [§5](#5-testing): unit, integration on real infrastructure, 10 E2E journeys, all in CI.
- [x] **8.6 Production readiness:** [§7](#7-production-readiness).
- [x] **8.7 AI-assisted development:** [§8](#8-ai-assisted-development) and [`docs/ai-usage/`](docs/ai-usage/README.md).

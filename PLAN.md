# PLAN.md — Fena Orders Module

Master plan for the Fena full-stack assessment (Orders module). This is the single source of truth for **scope, versions, build order and definition of done**. Detailed specs live in `docs/`:

| Doc | Purpose |
|---|---|
| `docs/assignment.md` | Original brief (acceptance criteria; plan wins on logged deviations) |
| `CLAUDE.md` | Rules of engagement for the AI agent (read every session) |
| `docs/architecture.md` | Production architecture, local topology, data flows, diagram |
| `docs/business-rules.md` | Pricing, VAT, coupons, stock, status machine, all assumptions |
| `docs/db.md` | Schema, indexes, migrations, seed data |
| `docs/server.md` | NestJS (Express) API + worker: classic module/controller/service/repository, queues, auth |
| `docs/client.md` | Next.js feature-based structure, UI/UX spec, shadcn design system |
| `docs/api.md` | BFF (`/api`) + internal Orders API (`/v1`) contracts, error codes, SSE events |
| `.claude/skills/testing/SKILL.md` | How to write tests (Vitest + Playwright) |
| `.claude/skills/ship-block/SKILL.md` | Commit → push dev → auto-merge to main flow |

Repo: `https://github.com/Guts0984/test-assignment-fena.git` — branches `main` (green only) and `dev` (work).

---

## 1. Goal & success criteria

Build the Orders module of an e-commerce app for GB/IE customers: browse → cart → order (coupon, VAT) → simulated payment (success/fail, retry) → 10-min auto-expiry (independent of browser) → confirmation email via resilient queue → async full refund → order management UI.

A reviewer must be able to:
```bash
git clone https://github.com/Guts0984/test-assignment-fena.git && cd test-assignment-fena
cp .env.example .env
docker compose up --build
# open http://localhost:8080  (app)   http://localhost:8025 (Mailpit inbox)
```
…and everything works: migrations + seed run automatically; nginx → Next (UI + BFF) → internal nginx listener → two Orders API replicas; a worker, Postgres, Redis, Mailpit.

Assessment deliverables (PDF §8) all land in `README.md` + `docs/`: setup, architecture diagram, decisions & assumptions, tests, production readiness, AI usage.

---

## 2. Decisions locked with the product owner

| Topic | Decision |
|---|---|
| Auth | Light login (seeded demo password, argon2id). Brute-force lockout keyed on **email + IP** (attacker only locks himself). Global per-IP limits in **nginx** (`limit_req`) + app-level per-IP counter in Redis. Documented as a demo stub; real auth is out of scope per PDF. |
| Order email | Checkout still asks for email (PDF §7.1). Server: customer must exist (`CUSTOMER_NOT_FOUND`) and must equal the signed-in customer (`EMAIL_MISMATCH`). |
| Seed | Generated, realistic, covering every edge case (see `docs/db.md`). |
| DB | PostgreSQL 18 + Drizzle ORM (SQL-first, functional). |
| Background work | Redis + BullMQ. Separate **worker** Nest app. Transactional **outbox** → BullMQ. Delayed expiry job + sweeper safety net. Email retries with exponential backoff + dead-letter. |
| Stock | Reserved atomically at order creation; released on expiry and on refund. `allowSellingWhenOutOfStock` permits negative stock (backorder). |
| Coupons | Only `customer.discountCoupons` (PDF wins). One coupon per order. Category coupon discounts **matching lines only**; `null` = whole order; rejected if no line matches. Discount applied **before VAT**. **Single-use**, consumed on successful payment; refund does **not** restore it. |
| Orders visibility | Customer sees **own orders only**. |
| Payment stub | User picks outcome: success or failure (+reason). After failure → can retry (success or fail again) until expiry. After success → can request refund. |
| Unpriced product | Shown disabled with "Not available in EUR/GBP"; API rejects too. |
| Refund | Async through worker: `paid → refund_pending → refunded`, restock, refund email. |
| Email | Mailpit container (real SMTP locally). Env-configurable failure rate to demo retries/DLQ. |
| Live updates | SSE (Redis pub/sub fan-out across API replicas) + countdown timer. |
| Monorepo | pnpm workspaces + Turborepo. |
| Frontend | Next.js 16 App Router, feature-based; RSC for first load + TanStack Query for mutations/live; `proxy.ts` (never `middleware.ts`). |
| **BFF** | **Next.js is the Backend-for-Frontend.** Browser → only Next (`/api/*` Route Handlers + RSC). Nest Orders API is internal-only (`/v1`, Docker network via nginx internal listener `:8081`), authenticated by `X-Internal-Token` + `Authorization: Session`. BFF owns the httpOnly cookie, CSRF/Origin checks, client-IP forwarding, view-model aggregation and SSE proxying. |
| UI | shadcn/ui, "Calm modern commerce": zinc neutrals + one warm accent, Geist, dark mode, persistent cart drawer, order timeline, search + category filter in URL. |
| Code style | **NestJS apps (api, worker): classic Nest** — modules, controllers, services, repositories (OOP + DI). **Everything else functional**: `packages/*` (domain rules, contracts, db schema, platform helpers) and `apps/web`. Business rules live in pure `packages/domain` and are called by services. |
| HTTP platform | **Express** (Nest default, `@nestjs/platform-express` + Express 5) — the brief doesn't ask for Fastify. |
| Git | Each finished block: commit → push `dev` → PR `dev→main` with auto-merge (merge commit) gated by GitHub Actions CI. Never wait for CI — keep building; check CI at the start of the next block. |
| Dev env | **Docker Desktop only** — host needs just Docker Desktop, git, gh (no Node/pnpm on host). `compose.yaml` = production-like images + `toolbox` service (profile `tools`) for all pnpm commands; `compose.dev.yaml` overlay = hot reload via Compose Watch. (No `.devcontainer` — dropped by the owner.) |

---

## 3. Versions (verified on npm / upstream, 2026-12-08)

**Rules:**
- **Default: caret range on the current major** (`"next": "^16.5.1"`) so minor/patch bug and security fixes flow in. The number after `^` is the minimum known-good version verified today.
- **Tilde (`~x.y.z`) only with a written reason** in the Notes column (e.g. a peer-dependency ceiling). Currently only `typescript` (`~6.0.3`).
- **Exact versions are forbidden** in `package.json` (no `"16.5.1"`), and so are `latest`, `*`, `x`, `>=`. `pnpm-workspace.yaml`: `savePrefix: '^'` (pnpm ≥11 ignores this key in `.npmrc`); do NOT set `saveExact`.
- **0.x packages** (`drizzle-orm`, `drizzle-kit`, `argon2`, `next-themes`, `cva`, `reflect-metadata`): `^0.y.z` already means "same minor" in semver, which is the right safety level.
- **Reproducibility comes from the committed `pnpm-lock.yaml`**, not exact pins: CI and Docker run `pnpm install --frozen-lockfile`. To take fixes: `pnpm update -r` (stays within ranges) → run tests → commit the lockfile.
- **Major upgrades** are deliberate: edit the range, update this table, note why in the commit.
- **Docker images: major (or major.minor where the project versions by branch) tags**, never `latest`.
- Never use deprecated APIs (see §3.5).

### 3.1 Runtime & infrastructure

| Component | Version | Notes |
|---|---|---|
| Node.js | **24 LTS** | Image `node:24-alpine`; `.nvmrc` = `24` (Docker images + CI); `"engines": { "node": ">=24" }`. (Changed from 26 at the owner's request.) |
| pnpm | **^12.26.0** | Corepack was removed from Node ≥25 → install with `npm i -g pnpm@12` in Dockerfiles; `"engines": { "pnpm": ">=12.26.0 <13" }`. (`packageManager` field requires an exact version, so we don't use it; Turborepo's workspace detection is satisfied by `"devEngines": { "packageManager": { "name": "pnpm", "version": "^12.0.0", "onFail": "warn" } }`: any pnpm 12 is fine (same lockfile format), so a mismatch only warns.) pnpm ≥11 reads only auth/registry keys from `.npmrc` → `savePrefix: '^'` and `engineStrict: true` live in `pnpm-workspace.yaml`. |
| PostgreSQL | **18** (≥18.7) | `postgres:18-alpine` — minor releases are bug/security only, auto-picked. PG 19 GA'd 2026-11-19 — too fresh for drizzle-kit 0.31 support; stay on 18. PG18 gives native `uuidv7()`. |
| Redis | **8** (≥8.10.3) | `redis:8-trixie` (AOF on). |
| nginx | **1.30** stable (≥1.30.4) | `nginx:1.30-alpine` — nginx versions by branch: 1.30 = stable branch (patches only); odd minors are mainline, so `1.30` is the correct "major". Upstream `resolve` + `resolver 127.0.0.11` for Docker DNS round-robin over API replicas. |
| Mailpit | **1** (≥1.34.0) | `axllent/mailpit:v1` (≥1.34.0 contains the SMTP crash security fix). |
| Playwright browsers | follow `@playwright/test` | E2E image = `node:24` base + `pnpm exec playwright install --with-deps chromium` at build time, so browsers always match whatever `^1.65.2` resolved to in the lockfile (the official `mcr…/playwright:vX.Y.Z` image would force an exact pin). |
| GitHub Actions | major tags `@vX` | Resolve latest major in Block 0 with `gh api repos/<owner>/<action>/releases/latest` (checkout, setup-node, pnpm/action-setup, upload-artifact, cache). |

### 3.2 Shared / tooling (root & packages)

| Package | Version | Notes |
|---|---|---|
| typescript | **~6.0.3** | NOT 7.x: `typescript-eslint` & `eslint-config-next` need `<6.1`, `@nestjs/schematics@12` needs `^6`. |
| turbo | ^2.11.14 | |
| zod | ^4.6.7 | Implements Standard Schema → used directly by Nest 12 pipes. |
| ts-pattern | ^5.9.2 | Exhaustive matching on unions/state machine. |
| eslint | ^10.16.0 | Flat config only. |
| typescript-eslint | ^8.75.0 | |
| eslint-plugin-functional | ^10.0.1 | Enforce FP in `packages/*` and `apps/web` (off for `apps/api`, `apps/worker`). |
| eslint-plugin-boundaries | ^7.4.5 | Enforce feature-based import rules in web, layering in api. v7 API: `boundaries/dependencies` with `policies`; element descriptors without the deprecated `mode`. |
| eslint-import-resolver-typescript | ^4.4.6 | Lets boundaries resolve `@fena/*` workspace imports (via the `@fena/source` condition) to real paths so package layering is enforced. |
| @eslint/js / globals | ^10.0.1 / ^17.15.0 | ESLint recommended rules / env globals for the flat config. |
| prettier | ^3.10.2 | |
| husky | ^9.1.7 | |
| lint-staged | ^17.7.0 | |
| @commitlint/cli / config-conventional | ^21.3.0 / ^21.3.0 | Conventional commits. |
| vitest / @vitest/coverage-v8 | ^5.1.2 / ^5.1.2 | |
| vite | ^8.4.2 | Peer of vitest for web tests. |
| @faker-js/faker | ^10.6.0 | Test data builders only. |
| tsx | ^4.23.15 | Scripts (seed, migrate in dev). |
| @types/node | ^24.19.4 | Match Node 24. |

### 3.3 Backend (apps/api, apps/worker, packages/db)

| Package | Version | Notes |
|---|---|---|
| @nestjs/core, /common, /platform-express, /testing | ^12.6.3 | Nest 12: ESM packages, Standard Schema validation built in. Default Express adapter. |
| @nestjs/cli | ^12.0.15 | |
| @nestjs/schematics | ^12.0.17 | |
| @nestjs/config | ^12.1.1 | `validationSchema` = zod schema (Standard Schema). |
| @nestjs/terminus | ^12.2.1 | Use new `HealthIndicatorService` API (legacy `HealthIndicator` removed). |
| @nestjs/bullmq | ^12.0.2 | |
| bullmq | ^6.7.13 | Use **Job Schedulers** (`upsertJobScheduler`), not deprecated repeatable jobs. |
| ioredis | ^6.1.1 | |
| express / @types/express | ^5.3.0 / ^5.0.6 | Express 5 (transitive via platform-express; types for `Request`/`Response`). |
| helmet | ^8.3.0 | Security headers. |
| supertest / @types/supertest | ^7.3.2 / ^7.2.1 | HTTP integration tests against `app.getHttpServer()`. |
| reflect-metadata | ^0.2.2 | |
| rxjs | ^7.8.2 | |
| drizzle-orm | ^0.45.4 | Stable line (1.0 is RC — do not use). |
| drizzle-kit | ^0.31.11 | Dev only. Known transitive deprecation warning (`@esbuild-kit/esm-loader`) — accepted, document in README. |
| pg / @types/pg | ^8.23.1 / ^8.23.1 | node-postgres driver. |
| argon2 | ^0.45.2 | argon2id. Native build → listed in `allowBuilds` in `pnpm-workspace.yaml` (pnpm ≥10 blocks dependency build scripts by default; only `argon2` and `esbuild` are allowed). |
| nodemailer / @types/nodemailer | ^10.6.4 / ^8.0.2 | SMTP to Mailpit. |
| pino / pino-http / nestjs-pino | ^10.4.0 / ^11.0.0 / ^5.3.2 | Structured JSON logs with requestId. |
| @swc/core / unplugin-swc | ^1.16.30 / ^2.0.0 | Decorator metadata in Vitest for Nest tests. |

### 3.4 Frontend (apps/web)

| Package | Version | Notes |
|---|---|---|
| next / eslint-config-next | ^16.5.1 / ^16.5.1 | Turbopack default. `proxy.ts` (export `proxy`). Async `params`/`searchParams`/`cookies()`. `output: "standalone"`. |
| react / react-dom | ^19.3.1 | |
| @types/react / @types/react-dom | ^19.3.3 / ^19.3.0 | |
| tailwindcss / @tailwindcss/postcss | ^4.3.5 / ^4.3.5 | CSS-first config (`@theme`), no `tailwind.config.js`. |
| shadcn (CLI) | ^4.24.1 | `pnpm dlx shadcn@4 init` / `add` (major tag). |
| tw-animate-css | ^1.4.0 | Replaces deprecated `tailwindcss-animate`. |
| class-variance-authority / clsx / tailwind-merge | ^0.7.1 / ^2.1.1 / ^3.7.3 | |
| lucide-react | ^1.89.0 | |
| radix-ui | ^1.8.3 | Unified Radix primitives package used by shadcn `new-york` components (added by `shadcn add`). |
| sonner | ^2.0.8 | Toasts (shadcn `toast` is deprecated). |
| next-themes | ^0.4.6 | |
| @tanstack/react-query | ^5.108.7 | |
| server-only | ^0.0.1 | Guards BFF/server modules from client bundles. |
| react-hook-form / @hookform/resolvers | ^7.93.0 / ^7.0.12 | zod v4 resolver. |
| nuqs | ^2.10.3 | Type-safe URL search params (filters). |
| date-fns | ^4.4.0 | |
| msw | ^3.0.10 | Component-test API mocking. |
| @testing-library/react / user-event / jest-dom | ^16.3.3 / ^14.6.14 / ^8.0.0 | |
| @vitejs/plugin-react / jsdom | ^6.3.1 / ^31.0.1 | |
| @playwright/test | ^1.65.2 | apps/e2e. |
| @axe-core/playwright | ^4.14.1 | apps/e2e (dev only): automated WCAG 2.1 AA check of key screens — the a11y target of Block 16 as a regression test. |

### 3.5 Deprecation blacklist (never use)

- Next: `middleware.ts` / `export function middleware` → **`proxy.ts` / `export function proxy`**; `next/legacy/image`; sync `params`/`cookies()`; `next lint` (use ESLint CLI); `experimental.turbo` (use top-level `turbopack`); `skipMiddlewareUrlNormalize` → `skipProxyUrlNormalize`.
- Tailwind: `tailwind.config.js` JS config, `@tailwind base/components/utilities` directives (use `@import "tailwindcss"`), `tailwindcss-animate`.
- shadcn: `toast` component (use `sonner`), `"style": "default"` (use `new-york`).
- Nest: `class-validator`/`class-transformer` DTOs (use zod + `StandardSchemaValidationPipe`); legacy Terminus `HealthIndicator`/`HealthCheckError`; `--webpack` builder.
- BullMQ: `repeat` option / `QueueScheduler` → **`upsertJobScheduler`**.
- Node: Corepack, `url.parse`, `new Buffer()`, `__dirname` in ESM (use `import.meta.dirname`).
- Zod v4: `z.string().email()` → `z.email()`; `.nonempty()` → `.min(1)`; `errorMap` → `error`.
- React 19: `forwardRef` (ref is a prop), `useFormState` → `useActionState`, `element.ref`.
- Docker: `docker-compose` v1 / top-level `version:` key in compose file.

---

## 4. Repository layout

```
.
├── PLAN.md  CLAUDE.md  README.md  .env.example  compose.yaml  compose.dev.yaml  compose.test.yaml
├── .claude/skills/{testing,ship-block}/SKILL.md
├── .github/workflows/ci.yml
├── docs/{architecture,business-rules,db,server,client,api}.md  docs/ai-usage/ (prompt excerpts)
├── infra/nginx/nginx.conf   (public :80 → web; internal :8081 → api replicas)
├── apps/
│   ├── api/       NestJS Orders API (Express) — internal-only, classic modules/controllers/services, stateless, scaled ×2
│   ├── worker/    NestJS standalone app — BullMQ processors + services + schedulers
│   ├── web/       Next.js 16 — UI + BFF (route handlers), feature-based
│   └── e2e/       Playwright suite
└── packages/
    ├── domain/    PURE business logic: money, VAT, pricing, coupons, state machine (zero deps but zod/ts-pattern)
    ├── contracts/ zod request/response schemas, error codes, SSE event types (shared Orders API ↔ BFF ↔ UI)
    ├── db/        Drizzle schema, migrations, seed, client factory (repositories live in each Nest app)
    ├── platform/  Framework-free shared bits: queue names + job payload schemas, outbox/SSE event types, email templates (pure render fns), logger cfg
    └── config/    tsconfig bases, eslint flat configs, vitest presets
```

---

## 5. Build blocks (in order)

Each block = one or more conventional commits, then **ship-block** skill (push `dev`, ensure auto-merge PR). Every block must leave `docker compose up --build` working. Tests are written **in the same block** as the code (see testing skill). Track with the task list.

### Block 0 — Bootstrap & guard rails
- `git init`, remote, `main` + `dev` branches; `.gitignore`, `.editorconfig`, `.nvmrc`, `pnpm-workspace.yaml` (`savePrefix: '^'`, `engineStrict: true`).
- Workspace packages export `src` under the custom condition `@fena/source` (used by tsc, Vitest, Next, ESLint) and `dist` by default (runtime) → no build needed to typecheck/test.
- Git hooks run on the host (no Node) → `.husky/pnpm.sh` runs pnpm natively if present, else via `docker compose run --rm toolbox`.
- pnpm workspace + turbo pipeline (`build`, `lint`, `typecheck`, `test`, `test:int`, `test:e2e`).
- `packages/config`: tsconfig bases (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, ESM `module: nodenext`), ESLint flat config incl. functional + boundaries rules, Vitest presets.
- husky + lint-staged + commitlint.
- CI workflow skeleton (`lint`, `typecheck`, `unit`) + resolve action major versions.
- GitHub setup via `gh`: enable `allow_auto_merge`, `allow_merge_commit`; protect `main` (require status check `ci-gate`, no force push). Create `dev`.
- `toolbox` service (profile `tools`).
- **DoD:** `docker compose run --rm toolbox pnpm lint typecheck test` green on empty packages; CI green; first PR auto-merged.

### Block 1 — Infrastructure skeleton
- `compose.yaml`: `postgres`, `redis`, `mailpit`, `migrate` (one-shot), `api` (`deploy.replicas: 2`), `worker`, `web`, `nginx` (only public port **8080** → nginx; Mailpit UI 8025; `api` publishes nothing). Healthchecks + `depends_on: condition: service_healthy / service_completed_successfully`.
- Multi-stage Dockerfiles per app (pnpm `fetch` + `deploy --prod`), non-root user, `tini`/`--init`.
- `compose.dev.yaml`: Compose Watch (`develop.watch` sync + rebuild), Nest `--watch`, `next dev`. Works on Docker Desktop for macOS/Windows/Linux (use `develop.watch` sync instead of bind mounts for source → fast file events; `WATCHPACK_POLLING` not needed).
- `compose.test.yaml`: tmpfs Postgres/Redis for integration + e2e runner.
- `infra/nginx/nginx.conf`: public server (all → web, rate-limit zones, SSE location, security headers, `X-Request-Id`, overwrite `X-Real-IP`) + internal server `:8081` (→ api upstream, Docker-network-only). (Spec in `docs/architecture.md` §5.)
- `.env.example` with every variable documented.
- **DoD:** `docker compose up --build` brings all containers healthy (apps can be hello-world).

### Block 2 — Database
- Drizzle schema for all tables in `docs/db.md`; generate SQL migration; commit `packages/db/migrations`.
- Programmatic migrator (`migrate` service) + idempotent seed (upsert by id) with the dataset in `docs/db.md`.
- `createDb(url)` client factory + exported `Db`/`Tx` types; Nest `DatabaseService` (in each app) wraps it with `transaction()`. Repositories are Nest `@Injectable` classes in the apps.
- **Tests:** integration — migrations apply on empty DB; seed idempotent (run twice → same counts); constraints (negative price, bad percentage) rejected.
- Test DBs: `@fena/db/testing` (`prepareTemplateDb` in Vitest globalSetup, `createTestDb()` per file = `CREATE DATABASE … TEMPLATE fena_template`), reused by api/worker integration tests. Turborepo strict env mode → `test:int` declares `passThroughEnv` (DATABASE_URL, REDIS_URL, …). CI `integration` job uses Postgres/Redis service containers.

### Block 3 — Domain core (pure, TDD)
- `packages/domain`: `Money` helpers (integer minor units, `roundHalfUp`), `vatRateFor(country)`, `priceFor(product, currency)`, `evaluateCoupon`, `priceOrder` (line-level breakdown), order/payment **state machine** (`transition(state, event) → Result`), `canPay`, `canRefund`, `isExpired(now)`.
- Result type (`ok/err`) — no throwing in domain.
- **Tests:** exhaustive unit tests + table-driven rounding cases + property-style invariants (total = net − discount + vat; discount ≤ net; all integers).

### Block 4 — API foundation
- Nest 12 + **Express** (default adapter), ESM, `ConfigModule` with zod env schema, `nestjs-pino` (requestId from nginx header), global `StandardSchemaValidationPipe`, global `DomainExceptionFilter` mapping `DomainException` → `{ error: { code, message, details }, requestId }`, `helmet()`, global prefix `v1`, global `InternalTokenGuard` (BFF-only API), graceful shutdown hooks, `/v1/health` (Terminus: db + redis). Infra modules: Database, Redis, Queue, Outbox, Events; `ClockService`, `IdService`.
- **Tests:** integration via `supertest(app.getHttpServer())` — health, validation error shape, unknown route 404 shape.
- Internal token is checked twice: an Express middleware **before routing** (so unknown paths can't be enumerated — they're 401 like everything else) and the global `InternalTokenGuard`. Only `/v1/health` is exempt.
- Tests run through Turborepo (`dependsOn: ^build`): Vitest global-setup files load workspace packages via Node, so their `dist/` must exist; test files themselves resolve `src` via `@fena/source`.

### Block 5 — Auth + brute-force protection
- Orders API: `POST /v1/auth/sessions`, `DELETE /v1/auth/sessions/current`, `GET /v1/auth/me` (A19). Opaque session token in Redis (`sess:<sha256>`, sliding TTL). Global `InternalTokenGuard` + `SessionGuard`; `@ClientIp()` from `X-Client-Ip`.
- (BFF side of login — cookie set/clear — is built in Block 12.)
- Lockout: `login:fail:<sha256(email)>:<ip>` (5 fails / 15 min → 15 min lock for that pair only); per-IP `login:ip:<ip>` (30 / 15 min). Dummy argon2 verify for unknown emails (timing-safe, no enumeration). Generic `INVALID_CREDENTIALS`; `TOO_MANY_ATTEMPTS` with `Retry-After`.
- nginx (public) `limit_req zone=login 10r/m burst=5 nodelay` on `/api/auth/login` per IP (+ `limit_req_status 429`).
- `AuthModule`: `AuthController`, `AuthService`, `SessionService`, `LockoutService`, `PasswordService`; global `SessionGuard` + `@Public()` decorator for login/health.
- **Tests (adversarial, see testing skill):** attacker IP spamming victim email gets 429; victim from other IP still logs in; correct password during lock from attacker IP still blocked; counter resets after success; unknown email same latency class & same error; nginx 429 under burst (e2e).

### Block 6 — Catalogue & coupons API
- `GET /products` (search, category, cursor pagination; price resolved for session currency; `availability`: `available | low_stock | backorder | out_of_stock | not_sold_in_currency`), `GET /products/:id`, `GET /me/coupons` (status: `available | expired | used`).
- **Tests:** integration for currency resolution & availability flags; search/category filters.

### Block 7 — Orders: quote, create, read
- `POST /orders/quote` (no side effects; same pricing fn as create).
- `POST /orders` with `Idempotency-Key`: in one transaction → lock products `FOR UPDATE` ordered by id → validate → reserve stock (conditional update) → validate coupon (owned, not expired, not used, applicable) → insert order + items (price snapshots) + `order_events(created)` + `outbox(order.created)`. Response 201.
- `GET /orders` (own, status filter, cursor), `GET /orders/:id` (own only → 404 for others).
- **Tests:** integration — happy path totals GB/IE; EUR customer; coupon category lines only; no matching line → error; expired/used coupon; email not found; email mismatch; out-of-stock blocked vs backorder allowed; **concurrency: 10 parallel orders for last 3 units → exactly 3 succeed**; idempotent replay returns same order; other customer's order → 404.

### Block 8 — Worker: outbox relay + expiry
- `apps/worker` (Nest `createApplicationContext`, classic modules: `OutboxModule`, `ExpiryModule`, `EmailModule`, `RefundsModule`; each = processor + service + repository): BullMQ queues `outbox`, `order-expiry`, `email`, `refund`.
- Job Scheduler `outbox-relay` (every 1 s): `SELECT … FOR UPDATE SKIP LOCKED LIMIT 100` pending outbox rows → enqueue with `jobId = outbox.id` (dedupe) → mark dispatched.
- `order.created` → delayed job `expire:<orderId>` at `expiresAt`.
- Scheduler `expiry-sweeper` (every 30 s) expires overdue orders missed by delayed jobs (restart/Redis loss safety net).
- Expire handler: conditional update (`WHERE payment_status IN ('awaiting_payment','failed') AND expires_at <= now()`), release stock, `abandonedOrdersCount++`, event, publish `order.updated` to Redis pub/sub. Idempotent.
- **Tests:** integration — expire handler idempotent; paid order never expires; sweeper catches orphaned order; relay doesn't double-enqueue under two concurrent relays.

### Block 9 — Payments stub + confirmation email
- `POST /orders/:id/payments` `{ outcome: "success" | "failure", failureReason? }` + `Idempotency-Key`.
  - Guard: own order, `payment_status ∈ {awaiting_payment, failed}`, `now < expires_at` (DB-level check, not only job).
  - failure → attempt row, `payment_status=failed`, event.
  - success → attempt row, atomically consume coupon (`UPDATE … SET used_at WHERE used_at IS NULL`; 0 rows → `COUPON_ALREADY_USED`, tx rollback), `payment_status=paid`, `order_status=confirmed`, `completedOrdersCount++`, `email_notifications(queued)` + `outbox(payment.succeeded)`, remove delayed expiry job (best-effort).
- Email processor: render HTML+text from order snapshot → nodemailer → Mailpit. `attempts: 8`, exponential backoff (2 s base, jitter). Each attempt updates `email_notifications` (`retrying`, `attempts`, `last_error`) and publishes event. On final failure → `failed` + moved to `email-dlq` queue; admin replay script `pnpm --filter worker dlq:replay`.
- `EMAIL_FAILURE_RATE` (0–1) simulated transient failures.
- **Tests:** integration — payment success path is not blocked by email (SMTP down → payment still 200); failure then success allowed; pay after expiry rejected; pay twice → `ORDER_NOT_PAYABLE`; idempotent replay; email retried until success (failure rate stub deterministic via injected `shouldFail`); DLQ after max attempts; Mailpit receives exactly one email per order (e2e).

### Block 10 — Refunds
- `POST /orders/:id/refund` + `Idempotency-Key` → 202; `payment_status=refund_pending`, `refunds(requested)`, outbox `refund.requested`.
- Refund processor: simulated provider latency (1–3 s), retries; success → `refunded`, `order_status=refunded`, restock, event, refund email.
- **Tests:** only paid orders refundable; double refund → 409; refund restocks; refund does not restore coupon; refund_pending visible.

### Block 11 — Live updates (SSE)
- Worker & API publish `order.updated` events to Redis channel `orders:<customerId>`. Orders API `GET /v1/orders/events` (SSE, session-scoped) subscribes; heartbeat every 15 s; `retry:` hint; nginx `proxy_buffering off` on both public and internal SSE locations. (BFF stream proxy in Block 12.)
- **Tests:** integration — event from worker reaches SSE client connected to a different API instance (two app instances in test).

### Block 12 — Web foundation
- Next 16.5 app, `output: "standalone"`, `typedRoutes: true`, Turbopack.
- Tailwind 4 + shadcn init (`new-york`, CSS variables, zinc base) + design tokens from `docs/client.md`; Geist fonts; `next-themes`; `sonner`; TanStack Query provider; nuqs adapter.
- **BFF layer**: `shared/bff/orders-api.ts` (server-only fetch to `ORDERS_API_URL` with internal token, session, client IP, request id, idempotency key; zod-parsed), `session-cookie.ts`, `route-handler.ts` (`handle()` and input helpers), CSRF check in the proxy; Route Handlers `/api/auth/login|logout|expired`, `/api/orders/events`. Browser client `shared/api/client.ts` → same-origin `/api/*` only.
- `proxy.ts`: redirect unauthenticated users (no session cookie) to `/login?next=…` (401 JSON for `/api/*`); redirect logged-in away from `/login`.
- App shell (header, nav, theme toggle, user menu, cart button), error/not-found/loading boundaries.
- Login page (spec in `docs/client.md`).
- **Tests:** BFF route-handler tests (cookie set/cleared, token never exposed, headers forwarded, CSRF rejected, upstream 401/5xx mapping); component tests for login form states (MSW); proxy redirect unit test.

### Block 13 — Catalogue + cart
- BFF routes: `/api/products`, `/api/products/[id]`; RSC loaders in `features/catalog/server`.
- Catalogue grid, search + category tabs (URL state), availability badges, product detail sheet/page, quantity stepper.
- Cart: client store (React context + reducer, persisted to `localStorage` per customer id, `try/catch`), drawer (Sheet on desktop, Drawer-like bottom sheet on mobile), line edits, live quote preview.
- **Tests:** cart reducer unit tests; product card availability rendering; add/remove flows.

### Block 14 — Checkout
- BFF routes: `/api/orders/quote`, `POST /api/orders` (the checkout page loads customer + coupons server-side).
- Two-column checkout: contact email (prefilled, editable), delivery country (from profile, read-only, flag), coupon picker (customer coupons with state + reason), sticky summary using `POST /orders/quote` (debounced), place-order with idempotency key, error mapping to inline messages.
- **Tests:** component — coupon not applicable reason shown; email mismatch error; submit disabled while pending.

### Block 15 — Orders list + detail
- BFF routes: `/api/orders`, `/api/views/order/[id]`, `/api/orders/[id]/payments`, `/api/orders/[id]/refund`.
- List: status tabs, responsive table→cards, countdown for unpaid, empty state, infinite scroll/“Load more”.
- Detail: header with status badges + expiry countdown ring; **Payment simulator** card (success / failure with reason), refund with confirm dialog; **timeline**; items & totals breakdown; live via SSE + toasts.
- **Tests:** component — action availability matrix per status; timeline rendering.

### Block 16 — UI polish pass (time-boxed, generous)
- Responsive audit 360 / 768 / 1280 / 1536; dark mode audit; skeletons everywhere; focus states & keyboard; `aria-live` for status; reduced-motion; empty/error states with illustrations (lucide compositions); micro-interactions (button loading, number transitions); Lighthouse a11y ≥ 95.

### Block 17 — E2E suite (Playwright, in Docker)
- Scenarios listed in testing skill §E2E. Runs against full compose with `PAYMENT_TTL_SECONDS=8`, `EMAIL_FAILURE_RATE` controlled per test via worker test hook env.
- CI job `e2e` (compose up, run, upload trace/report artifacts).

### Block 18 — Documentation & deliverables
- `README.md`: quick start, URLs, demo accounts, architecture diagram (Mermaid) + implemented/simulated/needed-for-prod table, key decisions, business assumptions, known limitations, testing approach & how to run, production readiness checklist, AI-assisted development summary with 3–5 representative prompt excerpts (`docs/ai-usage/`).
- Walk `docs/assignment.md` §8 item by item and tick each deliverable in the README.
- Final full run from a fresh clone (`git clean -xfd && docker compose down -v && …`).

---

## 6. Definition of Done (every block)

1. Code follows CLAUDE.md rules (FP, boundaries, no deprecations, version ranges per §3).
2. `docker compose run --rm toolbox pnpm lint typecheck test` green; integration tests for touched server code green (compose.test.yaml).
3. New behaviour covered per testing skill (business-critical paths first).
4. `docker compose up --build` still works from clean state.
5. Docs updated if a decision/assumption changed (`docs/business-rules.md` assumption log).
6. Shipped via **ship-block** skill; previous block's CI checked (fix red before new work).

## 7. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Nest 12 ESM + Vitest decorator metadata | `unplugin-swc` in Vitest config; spike in Block 4 first. |
| Express SSE behind nginx | `@Sse()` sets headers; also send `X-Accel-Buffering: no`; disable compression on that route. |
| SSE through the BFF | Route Handler (dynamic and Node runtime by default since Next 15), pipe upstream `body` as `ReadableStream`, abort upstream on `req.signal`; heartbeat from API keeps proxies alive. |
| Client IP lost through BFF | nginx overwrites `X-Real-IP`; BFF forwards as `X-Client-Ip`; API trusts it only with valid internal token; integration test proves per-IP isolation end-to-end. |
| Drizzle/PG18 type mismatch | Stay on PG 18 + drizzle ^0.45 (0.x caret = same minor); integration tests on real PG. |
| SSE through nginx buffered | Dedicated location with `proxy_buffering off`, `X-Accel-Buffering: no`, long `proxy_read_timeout`. |
| Docker DNS round-robin cache in nginx | `resolver 127.0.0.11 valid=10s` + `server api:3001 resolve` in `upstream` with `zone`. |
| CI e2e flakiness | Deterministic hooks (TTL env, failure injection), Playwright `expect.poll`, traces on failure, no `waitForTimeout`. |
| Squash-merge divergence dev/main | Use **merge commits** for dev→main. |

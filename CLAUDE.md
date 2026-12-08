# CLAUDE.md

Fena assessment: **Orders module** for a GB/IE e-commerce app. Monorepo: Next.js 16 (UI + **BFF**) → internal NestJS (Express) Orders API + NestJS worker, Postgres 18, Redis 8 + BullMQ, nginx, Mailpit — all in Docker.

**Read before working:** `PLAN.md` (scope, versions, block order) → the `docs/*.md` relevant to your block. `docs/assignment.md` is the original brief = **acceptance criteria** (read it at Block 0 and Block 18, and whenever unsure what the reviewers expect). Priority: PLAN.md/docs (our decisions) > assignment.md; every deliberate deviation from the brief must be in the assumption log (`docs/business-rules.md` §14) and the README. Business rules in `docs/business-rules.md` are authoritative; if code and doc disagree, stop and fix the doc or the code consciously (log the assumption).

## Golden rules

1. **Version ranges per `PLAN.md §3`.** Default `^<current-major>.x.y` so bug/security fixes flow in; `~` only with a written reason in PLAN.md; **exact versions in package.json are a bug**, as are `latest`/`*`/`>=`. Reproducibility = committed `pnpm-lock.yaml` + `--frozen-lockfile`. Add deps with `pnpm add <pkg>@^<major>` after checking the current version; new dependency → justify and add to the PLAN.md table in the same commit.
2. **No deprecated APIs.** Check `PLAN.md §3.5` blacklist. Examples: `proxy.ts` not `middleware.ts`; `sonner` not shadcn `toast`; BullMQ `upsertJobScheduler` not `repeat`; zod v4 `z.email()`; React 19 ref-as-prop, no `forwardRef`. When unsure, read the package's current docs before writing code.
3. **NestJS apps are classic Nest** (modules / controllers / services / repositories, Express). **Everything else is functional** (`packages/*`, `apps/web`).
4. **Feature-based architecture in `apps/web`.**
5. **Docker Desktop is the only dev environment.** Every Node/pnpm command (install, lint, typecheck, tests, codegen, shadcn, migrations) runs **inside containers** — never on the host. The host needs only Docker Desktop, `git` and `gh`. `docker compose up --build` from a fresh clone must always work.
6. **Money is integer minor units.** Never floats for money. All rounding through `packages/domain/money.ts`.
7. **Ship every finished block** with the `ship-block` skill (commit → push `dev` → auto-merge PR to `main`). Never block on CI; check it at the start of the next block and fix red first.
8. **Tests come with the code** (same block) — follow the `testing` skill.

## Code style — two worlds

### NestJS apps (`apps/api`, `apps/worker`) — classic Nest
- `Module → Controller → Service → Repository`, constructor DI, `@Injectable()` classes. Express adapter (default). The API is **internal-only** (called by the BFF): no cookies, no CORS; auth via `X-Internal-Token` + `Authorization: Session <token>`; client IP via `X-Client-Ip`.
- Controllers: routing, validation (`@Body({ schema })` with zod from `packages/contracts`), `@CurrentCustomer()`, status codes, mapping via `*.mapper.ts`. No DB/Redis access, no business rules.
- Services: orchestrate a use case — transaction, repositories, **call pure functions from `packages/domain` for every business rule** (pricing, VAT, coupon eligibility, status transitions), outbox, events. On a domain `err` → `throw new DomainException(code, details)`.
- Repositories: Drizzle queries for one aggregate, optional `tx` last param. No business decisions.
- Worker: `@Processor` classes extending `WorkerHost` delegate to services; schedulers via `upsertJobScheduler` in an `OnApplicationBootstrap` service.
- No `forwardRef`/circular modules; small focused modules; export only what other modules use.
- Time/ids via `ClockService`/`IdService` (overridable in tests). Config via `ConfigService<Env, true>`; no `process.env` elsewhere.

### Everything else (`packages/*`, `apps/web`) — functional
- Pure functions + data (`type`, not classes). `readonly` types, no mutation of inputs (`eslint-plugin-functional`: `immutable-data`, `no-let` (warn), `no-classes`, `no-this-expressions`).
- Side effects at the edges; dependencies as arguments.
- Errors as values: `Result<T, E>` (`ok`/`err`) from `packages/domain/result.ts`. Exhaustive `match` (ts-pattern) on unions.
- React: function components + hooks; logic in pure `model/*.ts` functions that are unit tested.

Lint: functional rules are `error` in `packages/**` and `apps/web/**`, **off** in `apps/api/**` and `apps/worker/**`.

## Repository map

```
apps/api      Nest HTTP API (Express). src/modules/<module>/{*.module.ts,*.controller.ts,*.service.ts,*.repository.ts,*.mapper.ts}
apps/worker   Nest standalone app. src/<area>/{*.processor.ts,*.service.ts,*.repository.ts}
apps/web      Next.js. src/app (routes only) · src/features/<feature> · src/shared
apps/e2e      Playwright
packages/domain     pure business logic (money, vat, pricing, coupons, state machine, result)
packages/contracts  zod API schemas, error codes, SSE event types — imported by api AND web
packages/db         drizzle schema, migrations, seed, db client factory
packages/platform   framework-free: queue names + payload schemas, event types, email templates, logger cfg
packages/config     tsconfig / eslint / vitest presets
infra/nginx   nginx.conf
docs/         architecture · business-rules · db · server · client · api
```

Dependency direction (enforced by eslint-plugin-boundaries): `domain ← contracts ← db ← platform ← apps`. `domain` imports nothing internal. `web` may import `domain` + `contracts` only (never `db`/`platform`).

## Web (feature-based) rules

**BFF rule:** the browser only calls same-origin `/api/*` (Next Route Handlers) and receives RSC. Never call the Orders API from client code, never expose `ORDERS_API_URL`/`INTERNAL_API_TOKEN`/the session token to the browser. Server-only modules (`features/*/server/**`, `shared/bff/**`) start with `import 'server-only'`. Route handlers are thin (`handle()` → feature server fn); RSC call feature server fns directly, not our own `/api`.


- `src/app/**` = routing only: `page.tsx`/`layout.tsx` compose feature components; no business logic, no fetch logic beyond calling a feature's server loader.
- `src/app/api/**/route.ts` = BFF Route Handlers (thin).
- `src/features/<name>/` = `components/`, `api/` (browser: TanStack queries/mutations → `/api/*`), `server/` (server-only: calls Orders API via `shared/bff`, used by RSC + route handlers), `model/` (pure fns, types), `hooks/`, `index.ts` (client-safe public API) + `server.ts` (server-only public API).
- `src/shared/` = `ui/` (shadcn components, never edited for feature logic), `lib/`, `api/` (browser fetch client for `/api`), `bff/` (server-only Orders API client, cookie, csrf, route helpers, SSE proxy), `config/`. Shared never imports features.
- Feature → feature imports only via `@/features/<x>` (index). No deep imports.
- Server Components by default; `"use client"` only for interactive leaves.
- UI spec and design tokens: `docs/client.md`. Use shadcn primitives; don't hand-roll what shadcn has.

## Commands (run via Docker)

```bash
cp .env.example .env
docker compose up --build                                   # full stack, prod-like → http://localhost:8080
docker compose -f compose.yaml -f compose.dev.yaml watch    # hot reload dev
docker compose run --rm toolbox pnpm --filter @fena/db db:generate  # new migration after schema change
docker compose run --rm migrate                             # apply migrations + seed
docker compose -f compose.test.yaml run --rm test pnpm test       # unit
docker compose -f compose.test.yaml run --rm test pnpm test:int   # integration (tmpfs PG/Redis)
docker compose -f compose.yaml -f compose.e2e.yaml up -d --build --wait            # E2E stack (own project, no host ports)
docker compose -f compose.yaml -f compose.e2e.yaml --profile e2e run --rm e2e     # Playwright (10 journeys)
docker compose run --rm toolbox pnpm install                # deps live in a Docker volume, not on the host
docker compose run --rm toolbox pnpm lint
docker compose run --rm toolbox pnpm typecheck
docker compose run --rm toolbox pnpm --filter @fena/domain test --watch   # fast TDD loop
```

Adding a shadcn component: `docker compose run --rm toolbox pnpm --filter web dlx shadcn@4 add <name>`.

`toolbox` = `node:24-alpine` + pnpm, repo bind-mounted at `/app`, `node_modules` + pnpm store in named volumes (avoids host/container native-module mismatch, e.g. argon2, and slow bind-mount I/O on macOS/Windows). Defined in `compose.yaml` under `profiles: [tools]`, so `docker compose up` doesn't start it. Only `git`/`gh` run on the host.

URLs: app + BFF `http://localhost:8080` (`/api/*` = BFF), Mailpit `http://localhost:8025`. The Orders API is not published; debug it with `docker compose exec web wget -qO- --header "X-Internal-Token: …" http://nginx:8081/v1/health`. Demo password for all seeded customers: `Password123!` (see `docs/db.md`).

## Conventions

- TypeScript strict + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`. No `any`, no `as` casts except at validated boundaries (after zod parse). No non-null `!`.
- ESM everywhere (`"type": "module"`, `.js` extensions in relative imports for Node packages, `import.meta.dirname`).
- Naming: files `kebab-case.ts`; types `PascalCase`; functions `camelCase` verbs (`priceOrder`, `reserveStock`); DB columns `snake_case`, TS fields `camelCase`.
- Branded ids: `OrderId`, `CustomerId`, `ProductId` (`packages/domain/ids.ts`).
- Validation: zod schemas from `packages/contracts` at every boundary (HTTP in, HTTP out in web client, queue payloads, env).
- API errors: `{ error: { code, message, details? }, requestId }` with codes from `packages/contracts/errors.ts`. Never leak stack traces.
- Logging: pino structured, include `requestId`, `orderId`, `customerId`; never log passwords, session ids, full emails (mask).
- Time: store `timestamptz` UTC; Nest code uses `ClockService.now()`, pure code takes `now` as an argument (tests control time).
- Config: all env read once via zod schema in `ConfigModule`; no `process.env` elsewhere.
- Commits: Conventional Commits (`feat(orders): …`, `test(auth): …`, `chore(infra): …`), small and focused, English.

## Invariants you must never break

- Order totals are computed only by `packages/domain/pricing.ts`; API and web preview use the same function.
- All status changes go through `packages/domain/order-state.ts` `transition()` and persist with a **conditional UPDATE** on the expected current status (optimistic concurrency).
- Side effects (emails, expiry scheduling, refunds) only via the **outbox** written in the same transaction as the state change.
- Stock reservation/release and coupon consumption are atomic SQL updates inside the order/payment transaction.
- Worker handlers are idempotent (safe to run twice).
- Lockout key is always `(email, ip)` — never lock an account by email alone.
- A customer can only read/act on their own orders (404 otherwise, never 403 — no existence leak).
- The Orders API is never reachable from the browser; the session token never reaches browser JS.

## When stuck / before finishing a block

- Ambiguous business rule → check `docs/business-rules.md` assumptions; if missing, choose the simplest reasonable rule, add it to the assumption log, mention it in the commit body.
- Before marking a block done: run the DoD checklist in `PLAN.md §6`.
- Keep `README.md` deliverables in mind; note interesting AI interactions in `docs/ai-usage/` as you go (PDF §8.7).

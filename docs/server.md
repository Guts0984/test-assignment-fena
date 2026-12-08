# Server — NestJS 12 (Express) Orders API (internal) + Worker

The Orders API is **internal-only**: it is called by the Next.js BFF over the Docker network (`http://nginx:8081/v1`), never by browsers. It has no cookies, no CORS, no CSRF concerns — those live in the BFF.

## 1. Style: classic NestJS

The assessment doesn't specify a platform, so we use Nest's **default Express adapter** (`@nestjs/platform-express`, Express 5).

Inside `apps/api` and `apps/worker` we write **idiomatic, classic Nest**: `Module → Controller → Service (→ Repository)` classes with constructor DI. The "functional everywhere else" rule applies to `packages/*` and `apps/web`, not to Nest apps.

```
HTTP ─▶ Controller ─▶ Service ─▶ Repository (Drizzle) ─▶ Postgres
           │             │
           │             ├─ packages/domain  (pure fns: priceOrder, transition, evaluateCoupon…)
           │             └─ OutboxService / EventsPublisher / QueueProducer (Nest providers)
           ▼
   zod schemas (packages/api-schema) via @Body({ schema }) + StandardSchemaValidationPipe
```

| Layer | Responsibility | Must NOT |
|---|---|---|
| `*.module.ts` | Wire controllers/providers, import infra modules, export services other modules need | contain logic |
| `*.controller.ts` | Routing, validation (`@Body({ schema })`, `@Param(…, { schema })`), `@CurrentCustomer()`, `@Headers('idempotency-key')`, HTTP codes, map to response DTO | touch DB/Redis, contain business rules |
| `*.service.ts` | Use-case orchestration: transactions, call domain functions, repositories, outbox, publish events. Throws `DomainException(code, details)` on business errors | build SQL directly for complex queries (use repository), know about HTTP |
| `*.repository.ts` | Drizzle queries for one aggregate; accept optional `tx` | contain business decisions |
| `packages/domain` | Pure rules: pricing, VAT, coupon eligibility, status transitions, availability. Returns `Result` | import Nest, DB or anything with I/O |

Rules:
- Business **rules** live in `packages/domain` (shared with web for the checkout preview and with the worker). Services **orchestrate**: they call `priceOrder()`, get a `Result`, and on `err` throw `new DomainException(result.error.code, result.error.details)`.
- One global `DomainExceptionFilter` maps `code → HTTP status` (`error-http-map.ts`, exhaustive `satisfies Record<ErrorCode, number>`) and formats `{ error, requestId }`. Unknown errors → 500 `INTERNAL_ERROR`, logged with stack.
- Time through the injectable `ClockService` (`now()`) → tests override it.
- Transactions: `DatabaseService.transaction(async (tx) => …)`; repository methods take `tx?: Tx` as the last parameter. Rollback on throw.
- DTO typing: `type CreateOrderDto = z.infer<typeof createOrderSchema>` from `packages/api-schema` (no class-validator classes).
- Response mapping: `OrdersMapper` (static or injectable) → contracts response types; controllers never return raw DB rows.

## 2. apps/api layout

```
src/
  main.ts                         NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true })
                                  helmet(), setGlobalPrefix('v1'), no CORS (not browser-facing),
                                  useGlobalPipes(new StandardSchemaValidationPipe()), useGlobalFilters(DomainExceptionFilter),
                                  enableShutdownHooks()
  app.module.ts
  config/env.schema.ts            zod env schema → ConfigModule.forRoot({ validationSchema, isGlobal: true })
  common/
    decorators/current-customer.decorator.ts
    guards/internal-token.guard.ts  global: X-Internal-Token must equal INTERNAL_API_TOKEN (timingSafeEqual) — except /v1/health
    guards/session.guard.ts       Authorization: Session <token> → SessionService.resolve() → request.customer (@Public() to skip)
    decorators/client-ip.decorator.ts  X-Client-Ip (validated IP format; only meaningful after internal-token guard)
    filters/domain-exception.filter.ts
    exceptions/domain.exception.ts
    errors/error-http-map.ts
    interceptors/request-id.interceptor.ts   (X-Request-Id from nginx, else uuid)
    clock.service.ts
  infra/
    database/   database.module.ts  database.service.ts (pg Pool + drizzle, transaction())
    redis/      redis.module.ts     redis.service.ts (ioredis client + shared subscriber)
    queue/      queue.module.ts     (BullModule.registerQueue producers only)
    outbox/     outbox.module.ts    outbox.service.ts (write(tx, event))
    events/     events.module.ts    events.publisher.ts (PUBLISH orders:{customerId})
    health/     health.module.ts    health.controller.ts (Terminus HealthIndicatorService: db, redis)
  modules/
    auth/       auth.module.ts  auth.controller.ts (POST /v1/auth/sessions, DELETE /v1/auth/sessions/current)  auth.service.ts  session.service.ts  lockout.service.ts  password.service.ts
    customers/  customers.module.ts  customers.repository.ts  (no controller — used by auth/orders)
    catalog/    catalog.module.ts  catalog.controller.ts  catalog.service.ts  products.repository.ts
    coupons/    coupons.module.ts  coupons.controller.ts  coupons.service.ts  coupons.repository.ts
    orders/     orders.module.ts  orders.controller.ts  orders.service.ts  orders.repository.ts  orders.mapper.ts
                idempotency.service.ts  idempotency.repository.ts
    payments/   payments.module.ts  payments.controller.ts  payments.service.ts  payment-attempts.repository.ts
    refunds/    refunds.module.ts  refunds.controller.ts  refunds.service.ts  refunds.repository.ts
    live/       live.module.ts  live.controller.ts (@Sse)  live.service.ts (fan-out from Redis subscriber)
```

Module dependencies: `orders` imports `customers`, `catalog` (ProductsRepository export), `coupons`; `payments` and `refunds` import `orders`. No circular imports (no `forwardRef`).

## 3. apps/worker layout (classic Nest, standalone context)

```
src/
  main.ts                 NestFactory.createApplicationContext(WorkerModule); enableShutdownHooks()
  worker.module.ts        ConfigModule, LoggerModule, InfraModule + one module per job area
  schedulers.service.ts   OnApplicationBootstrap → queue.upsertJobScheduler(...):
                            outbox-relay every 1 s · expiry-sweeper every 30 s · idempotency-gc every 1 h
  infra/       infra.module.ts (BullModule + registerQueue with per-queue retry defaults)
               database.service.ts  redis.service.ts  events.publisher.ts  clock.service.ts
  outbox/      outbox-relay.processor.ts   outbox-relay.service.ts   outbox.repository.ts
  expiry/      expiry.processor.ts         expiry.service.ts         (expire one + sweep)
  email/       email.processor.ts          email.service.ts          mail-transport.service.ts (nodemailer + EMAIL_FAILURE_RATE)
  refunds/     refund.processor.ts         refund.service.ts         refunds.repository.ts   payment-provider.stub.ts
  maintenance/ maintenance.processor.ts    maintenance.service.ts    (idempotency-key cleanup)
  shared/      orders.repository.ts        email-notifications.repository.ts
  health/      heartbeat.service.ts (refreshes a 15 s Redis key)   healthcheck.ts (compose: key exists?)
  scripts/     retry-failed-emails.ts
```

Processors are `@Processor('email') class EmailProcessor extends WorkerHost` → `process(job)` delegates to `EmailService.send(job.data, { finalAttempt })`. A failure is recorded and rethrown so BullMQ retries it; on the final attempt the notification becomes `failed` + an `email_failed` timeline event, and the job stays in BullMQ's failed list.

Repositories duplicated between api and worker are intentionally small (different queries per app). Shared pieces that are framework-free live in packages: Drizzle schema/client factory (`packages/db`), typed outbox + queue names + job payload zod schemas + pub/sub channels + email templates (`packages/messaging`), rules (`packages/domain`).

Job options defaults: `removeOnComplete: { age: 86400, count: 1000 }`, `removeOnFail: { age: 604800 }`.

| Queue | Job | Attempts | Backoff | Concurrency |
|---|---|---|---|---|
| outbox | relay (scheduler) | 1 | — | 1 |
| order-expiry | expire-<id> (delayed) / sweep | 5 | exponential 1 s | 10 |
| email | send:<notificationId> | 8 | custom: `min(2^n·2s, 5min) ± 20% jitter` | 5 |
| refund | refund:<orderId> | 5 | exponential 2 s | 5 |

Paid orders: after payment commit the API calls `queue.remove('expire:<id>')` best-effort; the expiry handler is a no-op anyway.

## 4. Auth & abuse protection (apps/api/modules/auth)

- `PasswordService`: argon2id (`memoryCost 19456, timeCost 2, parallelism 1`); `DUMMY_HASH` computed in `onModuleInit` for unknown emails.
- `LockoutService` (Redis):
  - two `rate-limiter-flexible` Redis limiters: `login:pair:{sha256(lower(email))}:{ip}` (5 per 15 min, then blocked 15 min) and `login:ip:{ip}` (30 per 15 min, then blocked 15 min).
  - Lua script for atomic `INCR + EXPIRE NX` and lock set.
  - `AuthService.login` order: ip lock → pair lock → verify password → on fail incr both → on success reset the pair limiter and reward the IP limiter.
- `SessionService`: token = `randomBytes(32).base64url`, Redis `sess:{sha256(token)}` → `{ customerId, createdAt }`, TTL 7 d sliding (refresh if <6 d left). Returned once in `POST /v1/auth/sessions`; the **BFF** stores it in the httpOnly cookie. `DELETE /v1/auth/sessions/current` deletes the key.
- Client IP: `@ClientIp()` reads `X-Client-Ip`, which the BFF copies from nginx's `X-Real-IP` (nginx always overwrites it). Trusted only because the internal-token guard passed. Missing/invalid → reject login with 400 (never fall back to a shared key like the BFF's IP — that would let one attacker lock everyone).
- CSRF/Origin: handled in the BFF, not here.

## 5. Service sketch (OrdersService.create)

```ts
@Injectable()
export class OrdersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly customers: CustomersRepository,
    private readonly products: ProductsRepository,
    private readonly coupons: CouponsRepository,
    private readonly orders: OrdersRepository,
    private readonly outbox: OutboxService,
    private readonly clock: ClockService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async create(customerId: CustomerId, dto: CreateOrderDto): Promise<OrderDetailResponse> {
    return this.db.transaction(async (tx) => {
      const customer = await this.customers.findByEmail(dto.email, tx);
      if (!customer) throw new DomainException('CUSTOMER_NOT_FOUND');
      if (customer.id !== customerId) throw new DomainException('EMAIL_MISMATCH');

      const products = await this.products.lockByIds(sortedIds(dto.items), tx);   // FOR UPDATE, ordered
      const coupon = dto.couponCode ? await this.coupons.findForCustomer(customer.id, dto.couponCode, tx) : null;

      const priced = priceOrder({ customer, products, items: dto.items, coupon });  // pure domain
      if (!priced.ok) throw new DomainException(priced.error.code, priced.error.details);

      await this.products.reserveStock(priced.value.lines, tx);                    // throws INSUFFICIENT_STOCK
      const order = await this.orders.insert(
        buildNewOrder({ priced: priced.value, customer, now: this.clock.now(), ttlSeconds: this.config.get('PAYMENT_TTL_SECONDS') }), tx);
      await this.orders.appendEvent(order.id, 'created', {}, tx);
      await this.outbox.write({ type: 'order.created', aggregateId: order.id, payload: { orderId: order.id, expiresAt: order.expiresAt } }, tx);
      return OrdersMapper.toDetail(order, this.clock.now());
    });
  }
}
```
Idempotency is handled by `IdempotencyService.run(customerId, scope, key, body, () => this.ordersService.create(...))` called from the controller.

## 6. Live updates

- `EventsPublisher` (api + worker) → `PUBLISH orders:{customerId} json` (event schema from `packages/api-schema`).
- `LiveController` `@Sse('orders/events')` returns an `Observable<MessageEvent>` from `LiveService`, which holds **one shared Redis subscriber per API instance** (`redis.duplicate()`) and fans out in memory by customerId (an RxJS `Subject` per customer, ref-counted) — no Redis connection per browser tab. Heartbeat 15 s via `interval`. Cleanup on `req.on('close')`.

## 7. Config (`.env.example` keys)

```
NODE_ENV=production
APP_ORIGIN=http://localhost:8080          # BFF Origin check
INTERNAL_API_TOKEN=change-me-local-only   # BFF ↔ Orders API shared secret
DATABASE_URL=postgres://fena:fena@postgres:5432/fena
REDIS_URL=redis://redis:6379
SESSION_TTL_SECONDS=604800
COOKIE_SECURE=false                       # BFF cookie
PAYMENT_TTL_SECONDS=600
EMAIL_FROM="Fena Shop <orders@fena.local>"
SMTP_HOST=mailpit
SMTP_PORT=1025
EMAIL_FAILURE_RATE=0.3          # demo retries; 0 for clean runs
REFUND_FAILURE_RATE=0
LOGIN_MAX_FAILS_PER_PAIR=5
LOGIN_MAX_FAILS_PER_IP=30
LOGIN_WINDOW_SECONDS=900
ORDERS_API_URL=http://nginx:8081/v1   # BFF → Orders API (internal LB)
LOG_LEVEL=info
SEED_RESET=false
```

## 8. Observability

- pino JSON, `requestId`, redaction paths (`req.headers.cookie`, `password`, `*.email` masked).
- Health: `GET /v1/health` (Terminus `HealthIndicatorService`: db `SELECT 1`, redis `PING`). Worker: compose healthcheck runs `node dist/health/healthcheck.js` (the `worker:hb` key, refreshed every 5 s with a 15 s TTL, still exists).
- Graceful shutdown: API stops accepting, closes SSE streams, drains; worker `worker.close()` waits for active jobs.

## 9. Testing focus (see testing skill)

- Unit: domain (100% of rules); services with mocked repositories only where logic branches are non-trivial (lockout decisions, idempotency); error map exhaustiveness.
- Integration (real PG + Redis, `supertest` against `app.getHttpServer()`): every endpoint's happy path + its error codes; concurrency (stock, pay-vs-expire, double pay); worker handlers idempotency; relay dedupe; email retry/DLQ with injected transport.

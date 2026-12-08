# Architecture

## 1. Principles

- **Stateless API replicas** (scale horizontally); all state in Postgres (source of truth) and Redis (sessions, rate-limit counters, queues, pub/sub).
- **Separate workloads**: request/response API vs background worker (expiry, emails, refunds, outbox relay) — scaled and deployed independently.
- **Transactional outbox**: every side effect is a row written in the same DB transaction as the state change → no lost emails/expiries on crash between commit and enqueue.
- **Idempotent consumers + conditional updates**: at-least-once delivery is safe; races (pay vs expire) resolved by the database.
- **BFF (Backend-for-Frontend)**: the browser talks **only to Next.js** (`/api/*` Route Handlers + RSC). The Orders API (Nest) is **internal-only** — never exposed publicly. Next owns the session cookie, CSRF checks, client-IP forwarding and response shaping for the UI.
- **Defence in depth for abuse**: nginx per-IP limits → app per-(email, IP) lockout.
- **Classic Nest apps over a pure domain core**: API and worker are idiomatic Nest (modules/controllers/services/repositories, Express); all business rules are pure functions in `packages/domain`, shared by API, worker and web.

## 2. Production architecture (target)

```mermaid
flowchart LR
  user([Customer browser])
  subgraph Edge
    cdn[CDN / WAF]
    lb[Load balancer + TLS\n(nginx / ALB)]
  end
  subgraph App["Kubernetes / ECS"]
    web[Next.js web ×N\nUI + BFF\n(RSC + /api route handlers)]
    api[Orders API ×N\nNestJS + Express, stateless]
    worker[Worker ×M\nBullMQ processors]
  end
  subgraph Data
    pg[(PostgreSQL primary\n+ read replica)]
    redis[(Redis / ElastiCache\nqueues · sessions · rate limits · pub/sub)]
  end
  subgraph External
    psp[Payment provider\n(webhooks)]
    esp[Email provider\nSES / Postmark]
  end
  obs[[Observability\nlogs · metrics · traces · alerts]]

  user --> cdn --> lb
  lb -- "everything (/, /api/*)" --> web
  web -- "internal HTTP /v1\nAuthorization: Session · X-Internal-Token · X-Client-Ip" --> api
  api -- "SQL (tx + outbox)" --> pg
  api -- "sessions, limits, SSE pub/sub" --> redis
  worker -- "claim outbox (SKIP LOCKED)" --> pg
  worker -- "jobs: expiry · email · refund" --> redis
  worker -- "publish order.updated" --> redis
  redis -- "subscribe → SSE" --> api
  worker --> esp
  worker --> psp
  psp -. "webhook (prod)" .-> lb
  api & worker & web -.-> obs
```

| Component | Responsibility |
|---|---|
| CDN/WAF | TLS, static assets cache, bot/DDoS filtering, coarse IP rate limits |
| Load balancer / nginx | Public: everything → web; per-IP `limit_req` (stricter on `/api/auth/login`), request id, SSE pass-through. Internal listener: load-balances web → API replicas |
| Next.js web (UI + **BFF**) | UI rendering; BFF route handlers `/api/*`: session cookie (httpOnly) ↔ session token, CSRF/Origin check, forwards client IP + request id + internal token, calls Orders API, shapes view models for screens, normalises errors, proxies SSE stream |
| Orders API (internal) | Authenticates BFF (internal token) + session token, business operations: login/lockout, catalogue, quote, create order, payment stub, refund request, SSE source. Writes state + outbox atomically. Never does slow I/O in request path. No cookies, no browser concerns |
| Worker | Outbox relay, delayed expiry + sweeper, email sending with retries, refund processing, idempotency-key cleanup |
| PostgreSQL | Source of truth, constraints, row locks for stock/coupon, outbox table |
| Redis | BullMQ queues, sessions, rate-limit counters, pub/sub for live updates |
| Email provider | Real delivery (local: Mailpit) |
| Payment provider | Real payments/refunds via API + webhooks (local: stub) |

## 3. Local topology (docker compose)

```mermaid
flowchart LR
  b([Browser :8080]) --> nginxp[nginx public :80\nrate limits · routing]
  nginxp -- "/ and /api/* (BFF)" --> web[web — Next 16 standalone :3000\nUI + BFF route handlers]
  web -- "http://nginx:8081/v1 (internal only)" --> nginxi[nginx internal :8081\nround-robin]
  nginxi --> api1[api #1 :3001]
  nginxi --> api2[api #2 :3001]
  api1 & api2 --> pg[(postgres 18)]
  api1 & api2 --> rd[(redis 8)]
  worker[worker] --> pg
  worker --> rd
  worker -- SMTP :1025 --> mp[mailpit :8025 UI]
  migrate[[migrate + seed\none-shot]] --> pg
```

Only nginx `:8080` (→ container :80) and Mailpit `:8025` are published. The API containers publish nothing; port 8081 exists only on the Docker network.

Startup order: `postgres`, `redis` healthy → `migrate` completes → `api` (×2), `worker` → `web` → `nginx`.

## 4. Key flows

### 4.1 Create order
```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Next BFF
  participant A as Orders API
  participant P as Postgres
  B->>W: POST /api/orders (cookie fena_sid, Idempotency-Key, body)
  W->>W: Origin check, cookie → session token
  W->>A: POST /v1/orders (Authorization: Session, X-Internal-Token, X-Client-Ip, X-Request-Id)
  A->>P: BEGIN
  A->>P: idempotency lookup
  A->>P: SELECT products … FOR UPDATE (ordered by id)
  A->>A: priceOrder() (pure domain)
  A->>P: UPDATE products SET in_stock = in_stock - qty WHERE …
  A->>P: INSERT orders, order_items, order_events(created), outbox(order.created)
  A->>P: COMMIT
  A-->>W: 201 order (expiresAt, serverTime)
  W-->>B: 201 order view model
```

### 4.2 Expiry (independent of the browser)
```mermaid
sequenceDiagram
  participant R as Worker: outbox-relay (every 1s)
  participant P as Postgres
  participant Q as Redis/BullMQ
  participant X as Worker: expiry
  R->>P: claim pending outbox (SKIP LOCKED)
  R->>Q: add job expire-<orderId> delay = expiresAt - now (jobId dedupe)
  R->>P: mark dispatched
  Note over Q: 10 minutes later
  Q->>X: expire-<orderId>
  X->>P: conditional UPDATE … WHERE unpaid AND expires_at <= now()
  X->>P: release stock, abandoned_orders_count+1, order_events(expired)
  X->>Q: PUBLISH orders:<customerId> order.updated
  Note over X: Sweeper (every 30s) expires any overdue order whose job was lost
```

### 4.3 Payment success → email (non-blocking, retryable)
```mermaid
sequenceDiagram
  participant W as Browser → Next BFF
  participant A as Orders API
  participant P as Postgres
  participant Q as BullMQ
  participant E as Worker: email
  participant M as Mailpit (SMTP)
  W->>A: POST /api/orders/:id/payments {outcome: success}
  A->>P: BEGIN; guarded UPDATE → paid; consume coupon; counters;\nINSERT payment_attempts, email_notifications(queued), outbox(payment.succeeded); COMMIT
  A-->>W: 200 (immediately)
  Q->>E: email job (from relay)
  E->>M: SMTP send
  alt failure
    E->>P: status=retrying, attempts+1, last_error
    Note over E: exponential backoff, up to 8 attempts → status=failed (job kept in the failed list)
  else success
    E->>P: status=sent, order_events(email_sent)
  end
  E->>Q: PUBLISH order.updated → API SSE → BFF stream → browser timeline
```

### 4.4 Refund
`POST /refund` → `refund_pending` + outbox → worker refund job (simulated PSP, retries) → `refunded`, restock, refund email, event → SSE.

## 5. nginx spec (`infra/nginx/nginx.conf`)

Two `server` blocks:

**Public `listen 80`** (published as `:8080`) — everything goes to web (Next = UI + BFF):
- Client IP: `$remote_addr` (prod behind an LB: `real_ip_header X-Forwarded-For` + `set_real_ip_from <LB CIDR>` only). Always **overwrite** `proxy_set_header X-Real-IP $remote_addr;` and `X-Forwarded-For $remote_addr` so a client can't inject its own value.
- Zones: `limit_req_zone $binary_remote_addr zone=bff:10m rate=20r/s;` `zone=login:10m rate=10r/m;` `limit_req_status 429;` `limit_conn_zone $binary_remote_addr zone=conn:10m` (SSE: max 5 concurrent streams/IP).
- `location = /api/auth/login { limit_req zone=login burst=5 nodelay; proxy_pass http://web_upstream; }`
- `location = /api/orders/events { proxy_buffering off; proxy_cache off; proxy_read_timeout 1h; proxy_http_version 1.1; proxy_set_header Connection ""; limit_conn conn 5; proxy_pass http://web_upstream; }`
- `location /api/ { limit_req zone=bff burst=40 nodelay; client_max_body_size 64k; proxy_pass http://web_upstream; }`
- `location / { proxy_pass http://web_upstream; }` (pages + static; `/_next/static` long cache headers)
- Headers: `X-Request-Id $request_id` (pass + return), `X-Forwarded-Proto`; security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options DENY`).
- JSON 429 body matching the error shape: `{"error":{"code":"RATE_LIMITED","message":"Too many requests"}}`.

**Internal `listen 8081`** (not published; only the web container calls it):
- `allow 172.16.0.0/12; deny all;` (Docker network only).
- `upstream api_upstream { zone api 64k; server api:3001 resolve; keepalive 32; }` with `resolver 127.0.0.11 valid=10s ipv6=off;` → round-robin over API replicas.
- `location /v1/orders/events { proxy_buffering off; proxy_read_timeout 1h; … }`, `location /v1/ { proxy_pass http://api_upstream; }`. Pass through `X-Request-Id`, `X-Client-Ip`, `X-Internal-Token`, `Authorization` untouched.

In production the internal hop is a service-mesh/internal LB (Kubernetes Service), plus mTLS or a signed service token instead of a static shared secret.

## 6. Failure handling summary

| Failure | Behaviour |
|---|---|
| API crashes after commit, before enqueue | Outbox row still pending → relay enqueues later |
| Redis loses delayed expiry job | Sweeper expires overdue orders every 30 s |
| Worker down for an hour | Jobs wait in Redis; outbox grows; on restart, backlog processed; payments already blocked by `expires_at` guard in SQL |
| SMTP down | Email retries with backoff → failed list → `emails:retry` script; payment unaffected |
| Two API replicas | Sessions/limits/pubsub in Redis; SSE fan-out via pub/sub; BFF reaches them through the internal LB |
| API down | BFF returns 503 `UPSTREAM_UNAVAILABLE` with friendly UI; pages show error boundary with retry |
| Two workers | BullMQ guarantees single consumer per job; relay uses `SKIP LOCKED`; handlers idempotent |
| Concurrent orders for last item | Row locks + conditional decrement + DB CHECK constraint |
| Pay vs expire race | Both conditional updates; first commit wins |
| Duplicate client submit | Idempotency keys |

## 7. Implemented vs simulated vs needed for production

| Area | Local implementation | Production |
|---|---|---|
| Load balancing / rate limit | **Implemented**: nginx public + internal listener, 2 API replicas | Managed LB + WAF/CDN, distributed rate limiting at edge, internal LB/service mesh |
| BFF ↔ API trust | **Implemented**: private network + `X-Internal-Token` shared secret | mTLS / signed service tokens (e.g. JWT from workload identity) |
| Queue & scheduler | **Implemented**: Redis + BullMQ, job schedulers | Managed Redis (HA, persistence) or SQS/EventBridge |
| Outbox | **Implemented** (polling relay) | Same, or CDC (Debezium) at scale |
| Email | **Simulated** via Mailpit + failure injection | SES/Postmark, bounce webhooks, templates service |
| Payments/refunds | **Simulated** stub, user-chosen outcome | PSP (Stripe/Fena) intents + signed webhooks, reconciliation job |
| Auth | **Simulated** demo login + lockout | Real IdP (OIDC), MFA, CAPTCHA after N fails, device fingerprint |
| Secrets/config | `.env` | Secret manager, per-env config |
| Observability | pino JSON logs, health endpoints | OpenTelemetry traces, metrics (queue depth, failed jobs, expiry lag), alerts, dashboards |
| DB | Single PG container | Managed PG, PITR backups, read replica, migration pipeline |
| TLS | none (localhost) | TLS everywhere, HSTS, secure cookies |

## 8. Scaling notes

- API: CPU-bound only on argon2 (login) — keep argon2 params moderate, scale replicas.
- Worker: scale by queue; separate deployments per queue if email volume dominates.
- DB hot spots: product rows during flash sales → consider reservation table / Redis counters later.
- SSE connections: sticky not required (pub/sub), but cap per IP; move to dedicated realtime gateway if large.

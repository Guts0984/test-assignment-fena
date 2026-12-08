# Database — PostgreSQL 18 + Drizzle ^0.45

## 1. Principles

- Schema in `packages/db/src/schema/*.ts` (Drizzle `pgTable`), one file per aggregate. Migrations **generated** with `drizzle-kit generate` and **committed** (`packages/db/migrations`). Never `drizzle-kit push` outside throwaway dev.
- Migrations applied by the one-shot `migrate` compose service using `drizzle-orm/node-postgres/migrator` (runtime dep only, no drizzle-kit in prod image), then the idempotent seed.
- Ids: `uuid` default `uuidv7()` (PG18 native) for new rows; seeded customers/products keep string ids from the "existing system" (`text` PK, e.g. `cus_alice`, `prd_oak_sofa`).
- Money: `integer` minor units (`bigint` unnecessary: max order < 2^31 by limits) with `CHECK (>= 0)`.
- Time: `timestamptz` everywhere, default `now()`.
- Enums: PG enums via `pgEnum`.
- Every status change uses conditional updates (`WHERE status = expected`) — `rowCount` 0 means lost race → domain error.
- Case-insensitive email: `citext` extension (enabled in first migration).
- Connection: `pg.Pool` (max 10 per API instance, 5 per worker), `statement_timeout = 5s`, `idle_in_transaction_session_timeout = 10s`.

## 2. Enums

```
delivery_country: GB | IE
currency:         GBP | EUR
product_category: furniture | electronics          (nullable column = "no category")
order_status:     pending | confirmed | cancelled | refunded
payment_status:   awaiting_payment | failed | paid | expired | refund_pending | refunded
payment_outcome:  success | failure
failure_reason:   card_declined | insufficient_funds | authentication_failed
refund_status:    requested | succeeded | failed
email_type:       order_confirmed | refund_completed
email_status:     queued | sending | retrying | sent | failed
outbox_status:    pending | dispatched
```

## 3. Tables

### customers (existing data, extended)
| column | type | notes |
|---|---|---|
| id | text PK | `cus_*` |
| name | text not null | |
| email | citext unique not null | |
| password_hash | text not null | argon2id; **extension** for demo login |
| delivery_country | delivery_country not null | |
| order_currency | currency not null | |
| completed_orders_count | int not null default 0 check ≥0 | |
| abandoned_orders_count | int not null default 0 check ≥0 | |
| created_at / updated_at | timestamptz | |

### discount_coupons (normalised from `customer.discountCoupons[]`)
| column | type | notes |
|---|---|---|
| id | uuid PK default uuidv7() | |
| customer_id | text FK customers on delete cascade | |
| code | text not null | upper-case |
| expired | boolean not null default false | as in source data |
| discount_percentage | int not null check 1..100 | |
| category | product_category null | |
| used_at | timestamptz null | **extension**: single-use |
| used_order_id | uuid null FK orders | |
| unique(customer_id, code) | | |

### products (existing data)
| column | type | notes |
|---|---|---|
| id | text PK | `prd_*` |
| name | text not null | |
| short_description | text not null | |
| in_stock | int not null | may be negative only if allow_selling… (enforced by app + check below) |
| allow_selling_when_out_of_stock | boolean not null | |
| category | product_category null | |
| price_gbp_minor | int null check ≥0 | `priceList.gbpMinor` |
| price_eur_minor | int null check ≥0 | `priceList.eurMinor` |
| updated_at | timestamptz | |
| CHECK `in_stock >= 0 OR allow_selling_when_out_of_stock` | | DB-level oversell guard |
| index gin `to_tsvector('simple', name ‖ ' ' ‖ short_description)` | | search |

### orders
| column | type | notes |
|---|---|---|
| id | uuid PK default uuidv7() | |
| number | bigint generated always as identity unique | shown as `FN-000123` |
| customer_id | text FK customers | |
| email | citext not null | snapshot |
| delivery_country | delivery_country | snapshot |
| currency | currency | snapshot |
| vat_rate_bp | int not null | 2000 / 2300 |
| coupon_id | uuid null FK discount_coupons | |
| coupon_code | text null | snapshot |
| coupon_percentage | int null | snapshot |
| coupon_category | product_category null | snapshot |
| subtotal_minor, discount_minor, vat_minor, total_minor | int not null check ≥0 | |
| order_status | order_status not null | |
| payment_status | payment_status not null | |
| expires_at | timestamptz not null | |
| paid_at, expired_at, refunded_at | timestamptz null | |
| created_at, updated_at | timestamptz | |
| CHECK `total_minor = subtotal_minor - discount_minor + vat_minor` | | |
| index (customer_id, created_at desc, id) | | list + cursor |
| partial index (expires_at) WHERE payment_status IN ('awaiting_payment','failed') | | sweeper |

### order_items
| id uuid PK · order_id FK cascade · product_id text FK · product_name text · product_category product_category null · unit_price_minor int · quantity int check 1..20 · net_minor · discount_minor · vat_minor · total_minor (ints ≥0) · unique(order_id, product_id) |

### payment_attempts
| id uuid PK · order_id FK · outcome payment_outcome · failure_reason failure_reason null · idempotency_key text · created_at · unique(order_id, idempotency_key) |

### refunds
| id uuid PK · order_id FK unique (one full refund) · status refund_status · amount_minor int · attempts int default 0 · last_error text null · requested_at · completed_at null |

### order_events (timeline / audit, append-only)
| id uuid PK · order_id FK · type text (`created`, `payment_failed`, `payment_succeeded`, `expired`, `email_queued`, `email_retrying`, `email_sent`, `email_failed`, `refund_requested`, `refund_completed`, `refund_failed`) · data jsonb · created_at · index (order_id, created_at) |

### email_notifications
| id uuid PK (used as Message-ID) · order_id FK · type email_type · to_email citext · status email_status · attempts int · last_error text null · sent_at null · created_at · updated_at · unique(order_id, type) |

### outbox
| id uuid PK · type text (`order.created`, `payment.succeeded`, `refund.requested`, `refund.completed`) · aggregate_id uuid · payload jsonb · status outbox_status default pending · created_at · dispatched_at null · partial index (created_at) WHERE status='pending' |

### idempotency_keys
| customer_id text · key text · scope text (`orders.create`, `orders.pay`, `orders.refund`) · request_hash text · response_status int · response_body jsonb · created_at · PK(customer_id, scope, key) · cleanup: worker scheduler deletes > 24 h |

## 4. Critical SQL patterns (repositories)

```sql
-- reserve stock (per line, rows already locked FOR UPDATE ordered by id)
UPDATE products SET in_stock = in_stock - $qty, updated_at = now()
WHERE id = $id AND (in_stock >= $qty OR allow_selling_when_out_of_stock)
RETURNING in_stock;                      -- 0 rows → INSUFFICIENT_STOCK → rollback

-- pay (guarded transition)
UPDATE orders SET order_status='confirmed', payment_status='paid', paid_at=now(), updated_at=now()
WHERE id=$id AND customer_id=$cid AND payment_status IN ('awaiting_payment','failed') AND expires_at > now()
RETURNING *;

-- consume coupon
UPDATE discount_coupons SET used_at=now(), used_order_id=$order WHERE id=$c AND used_at IS NULL;

-- expire
UPDATE orders SET order_status='cancelled', payment_status='expired', expired_at=now(), updated_at=now()
WHERE id=$id AND payment_status IN ('awaiting_payment','failed') AND expires_at <= now()
RETURNING id;

-- outbox relay claim
SELECT * FROM outbox WHERE status='pending' ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED;
```

## 5. Seed data (`packages/db/src/seed/data.ts`)

All customers' password: **`Password123!`** (hashed at seed time; seed is idempotent: upsert by id/code, never resets counters or stock on re-run unless `SEED_RESET=true`).

### Customers
| id | name | email | country | currency | completed/abandoned | coupons (code · % · category · expired) |
|---|---|---|---|---|---|---|
| cus_alice | Alice Morgan | alice@example.com | GB | GBP | 3 / 1 | WELCOME10 · 10 · null · no; FURN20 · 20 · furniture · no; OLD15 · 15 · null · **yes** |
| cus_liam | Liam O'Brien | liam@example.ie | IE | EUR | 1 / 0 | ELEC15 · 15 · electronics · no; IRL5 · 5 · null · no |
| cus_sophie | Sophie Turner | sophie@example.com | GB | **EUR** | 0 / 0 | SAVE25 · 25 · null · no |
| cus_ciara | Ciara Walsh | ciara@example.ie | IE | **GBP** | 2 / 0 | — |
| cus_james | James Patel | james@example.com | GB | GBP | 0 / 3 | XMAS30 · 30 · null · **yes** |
| cus_niamh | Niamh Kelly | niamh@example.ie | IE | EUR | 5 / 1 | FURN50 · 50 · furniture · no; ELEC10 · 10 · electronics · no |
| cus_oliver | Oliver Smith | oliver@example.com | GB | GBP | 12 / 2 | VIP40 · 40 · null · no |
| cus_emma | Emma Byrne | emma@example.ie | IE | EUR | 0 / 0 | — |

### Products (prices ex-VAT, minor units; `—` = not sold in that currency)
| id | name | category | stock | allow OOS | GBP | EUR |
|---|---|---|---|---|---|---|
| prd_oak_sofa | Oak Frame Sofa | furniture | 6 | no | 50000 | 58000 |
| prd_walnut_table | Walnut Dining Table | furniture | 3 | no | 89900 | 104900 |
| prd_linen_chair | Linen Accent Chair | furniture | 0 | **yes** | 24900 | 28900 |
| prd_bookshelf | Modular Bookshelf | furniture | 0 | no | 15900 | 18500 |
| prd_desk | Standing Desk | furniture | 12 | no | 39900 | — |
| prd_bed_frame | Ash Bed Frame | furniture | 4 | no | — | 64900 |
| prd_floor_lamp | Arc Floor Lamp | furniture | 25 | no | 8900 | 10400 |
| prd_headphones | Studio Headphones | electronics | 40 | no | 12000 | 13900 |
| prd_speaker | Bookshelf Speaker Pair | electronics | 2 | no | 29900 | 34900 |
| prd_monitor | 27" 4K Monitor | electronics | 9 | no | 34900 | 39900 |
| prd_keyboard | Mechanical Keyboard | electronics | 0 | **yes** | 14900 | 16900 |
| prd_webcam | 4K Webcam | electronics | 0 | no | 9900 | 11500 |
| prd_router | Mesh Wi-Fi Router | electronics | 15 | no | — | 22900 |
| prd_ebook | E-Reader | electronics | 7 | no | 11999 | — |
| prd_charger | 65W USB-C Charger | electronics | 120 | no | 3999 | 4599 |
| prd_mug | Stoneware Mug | null | 60 | no | 1499 | 1799 |
| prd_candle | Cedar Scented Candle | null | 1 | no | 2199 | 2499 |
| prd_throw | Wool Throw Blanket | null | 8 | no | 6900 | 7900 |
| prd_giftcard | Gift Wrap Service | null | 0 | **yes** | 499 | 599 |
| prd_notebook | Dot-Grid Notebook | null | 30 | no | 1999 | 2299 |

Edge cases covered: low stock (1–4), out of stock blocked, backorder allowed, GBP-only, EUR-only, odd-cent prices for rounding (11999, 1999), category & global coupons, expired coupons, customers whose country ≠ currency region, customer with only expired coupons, customer with no coupons.

## 6. Test databases

- Integration tests use `compose.test.yaml` Postgres on tmpfs; each test file gets a fresh schema via `CREATE DATABASE test_<worker> TEMPLATE fena_template` (template = migrated DB, created once in global setup) → fast isolation.
- Never truncate the dev database from tests.

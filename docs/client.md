# Client — Next.js 16.5 (App Router): UI + BFF, Feature-Sliced Design, shadcn/ui

Next.js is the **Backend-for-Frontend**: the browser never calls the Orders API. Server Components and `/api/*` Route Handlers run on the Next server and call the internal Orders API (`ORDERS_API_URL`).

The PDF says visual design is not a priority, but we want a **pleasant, calm, trustworthy** UI that works perfectly from 360 px to wide desktop. Spend time here: it's what reviewers see first.

## 1. Structure — Feature-Sliced Design

The web app follows [Feature-Sliced Design](https://feature-sliced.design) as described in its
[Next.js guide](https://feature-sliced.design/docs/guides/tech/with-nextjs): Next's routing folder
`app/` sits at the project root and only re-exports; `src/` holds nothing but FSD layers. The FSD
`app`/`pages` layers are named `_app`/`_pages` so they can't clash with Next's routing folders.

```
apps/web/
  app/                 Next routing only, one line per file:
                         page.tsx     export { OrderPage as default } from '@/_pages/order'
                         route.ts     export { GET, POST } from '@/_app/api-routes/orders'
  proxy.ts             re-exports _app/proxy (Next 16 — NOT middleware.ts) + the static matcher
  steiger.config.js    FSD linter (run by `pnpm lint`)
  src/
    _app/              app-wide: proxy/ (auth redirects), layouts/ (root + shop shell, providers), boundaries/ (error UIs),
                       styles/globals.css, api-routes/ (BFF Route Handlers, one file per endpoint)
    _pages/            one slice per screen: login · catalog · product · checkout · orders · order · not-found
                       (ui/ incl. skeleton/not-found, api/ for page mutations/queries, model/ for page logic)
    widgets/           header (nav, live dot, theme, unpaid badge, account menu + sign-out) · cart-drawer
    features/          add-to-cart (used by the catalogue grid and the product page)
    entities/          product (card with action slot, price, availability) · cart (state, storage, quote, line, button)
                       order (status badges, expiry countdown, list/detail queries + keys) · customer (current customer, country labels)
    shared/
      api/             index.ts: browser client for /api (apiFetch, ApiError, useIntentMutation)
                       index.server.ts (server-only): Orders API client, request context, endpoint functions
      ui/              shadcn components + logo, page header, tone badge, quantity stepper, product art
      lib/             cn, duration, idempotency, countdown/debounce/media-query hooks
      config/          server env (zod)
      routes/          safe `next` redirect target after login
```

**Rules** (enforced: ESLint `boundaries` per layer + Steiger):
- A layer imports only layers below it: `_app → _pages → widgets → features → entities → shared`.
  Slices on the same layer never import each other.
- Other slices are reached only through a slice's public API: `index.ts`, or `index.server.ts` for
  server-only exports (`@/entities/customer/index.server`, `@/shared/api/index.server`).
- Pages first: code used by one page or widget lives in that slice. A feature or entity is extracted
  only when something is reused (Steiger's `insignificant-slice` rule flags single-use slices).
- Segments are named by purpose (`ui`, `api`, `model`, `lib`, `config`, `routes`), never `components`/`hooks`.

## 2. BFF & data fetching

```
Browser ──(cookie fena_sid)──▶ Next server
   │                              ├─ RSC page (_pages) ─────▶ shared/api endpoints ───┐
   │                              └─ /api/* (_app/api-routes) ▶ shared/api endpoints ─┤
   │                                                                                 ▼
   │                                                    shared/api/server/orders-api.ts (server-only)
   │                                                                                 │  X-Internal-Token, Authorization: Session,
   │                                                                                 │  X-Client-Ip, X-Request-Id, Idempotency-Key
   └─ never talks to Nest                                                            ▼
                                                                         nginx :8081 → Orders API ×2
```

- **Server-only code** (`shared/api/server/**`, `shared/config`, `entities/customer/api`) starts with `import 'server-only'` (package `server-only@^0.0.1`) so it can never land in a client bundle. It is exported only from `index.server.ts` files, so a client component importing a slice's `index.ts` never pulls it in.
- **Reads on first load**: Server Components (page slices) call the `shared/api` endpoint functions **directly** (no HTTP hop to our own route handlers), then hydrate TanStack Query (`HydrationBoundary` + `dehydrate`) for pages that live-update (orders list, order detail, checkout).
- **Client reads/refetch & mutations**: TanStack Query → `shared/api` (`apiFetch`) → same-origin `/api/*` Route Handlers → the same endpoint functions. Each mutation sends `Idempotency-Key` (generated once per user intent, kept in a ref until success); the BFF forwards it.
- **Route Handlers stay thin**: `export const POST = handle(async (req, ctx) => respond(await quoteOrder(ctx, await readBody(req, ctx, quoteRequestSchema))))`. The helpers (`handle`, `respond`, `readBody`, `readQuery`, `readIdempotencyKey`, `parseOrderId`) live in `shared/api/server/route-handler.ts`; an invalid input throws its error response and `handle` returns it, anything else becomes a generic 500. All BFF routes are dynamic: Next 15+ never caches route handlers unless they opt in with `force-static`, so no `dynamic`/`runtime` exports are needed; responses `Cache-Control: no-store`.
- **View models**: the BFF may aggregate several Orders API calls for one screen (`checkoutView()` for the checkout page, `/api/views/order/[id]`) and returns exactly what the screen needs. Money stays in minor units (formatting is a UI concern).
- **Session**: login route handler calls `POST /v1/auth/sessions`, sets `fena_sid` httpOnly cookie from the returned token; logout deletes it. The token is never readable by browser JS. Orders API 401 → BFF clears cookie → client redirects to `/login`.
- **Client IP**: BFF reads `x-real-ip` (set/overwritten by nginx) and forwards it as `X-Client-Ip` — this is what makes per-(email, IP) lockout work through the BFF.
- **CSRF**: the proxy rejects non-GET `/api/*` requests without same-origin `Origin` (or `Sec-Fetch-Site: same-origin`); bodies must be JSON; SameSite=Lax cookie.
- **Live**: `useOrderEvents()` opens `EventSource('/api/orders/events')`; the route handler streams the Orders API SSE through (`ReadableStream`, aborted on `req.signal`), and the client invalidates queries + toasts.
- **Errors**: BFF returns `{ error: { code, message, details }, requestId }` (Orders API codes passed through; BFF adds `CSRF_REJECTED`, `UPSTREAM_UNAVAILABLE`). Client maps codes to friendly copy (e.g. `_pages/checkout/model/error-copy.ts`).
- `proxy.ts`: if no `fena_sid` cookie and path not `/login` or `/api/auth/login` → redirect `/login?next=<path>` (pages) / 401 JSON (API routes); if cookie and `/login` → redirect `/`. Real validation happens at the Orders API.

## 3. Design system — "Calm modern commerce"

Tokens in `globals.css` via `@theme inline` + shadcn CSS variables (OKLCH).

| Token            | Light                                     | Dark                  | Use                                   |
| ---------------- | ----------------------------------------- | --------------------- | ------------------------------------- |
| background       | zinc-50 `oklch(0.985 0 0)`                | `oklch(0.145 0 0)`    | page                                  |
| card             | white                                     | `oklch(0.205 0 0)`    | surfaces                              |
| foreground       | zinc-950                                  | zinc-50               | text                                  |
| muted-foreground | zinc-500                                  | zinc-400              | secondary text                        |
| primary          | **warm terracotta** `oklch(0.55 0.14 45)` (AA 5.1:1 on white) | `oklch(0.70 0.13 45)` | primary CTA, focus ring, active tab   |
| success          | emerald `oklch(0.65 0.15 160)`            |                       | paid, sent                            |
| warning          | amber `oklch(0.78 0.15 80)`               |                       | awaiting payment, low stock, retrying |
| destructive      | rose `oklch(0.60 0.20 20)`                |                       | failed, expired, out of stock         |
| info             | sky `oklch(0.68 0.12 230)`                |                       | refund pending, backorder             |
| radius           | `0.75rem` (cards `1rem`, pills full)      |                       |                                       |

- Fonts: **Geist Sans** (UI), **Geist Mono** with `tabular-nums` for all money, quantities, order numbers, countdowns.
- Type scale: page title `text-2xl/8 font-semibold tracking-tight` (mobile) → `text-3xl` (md); section `text-lg font-medium`; body `text-sm`; meta `text-xs text-muted-foreground`.
- Spacing: container `max-w-6xl px-4 md:px-6`, section gap `gap-6 md:gap-8`, card padding `p-4 md:p-6`.
- Elevation: borders over shadows (`border bg-card`), hover `shadow-sm` + `-translate-y-0.5` (respect `prefers-reduced-motion`).
- Motion: `tw-animate-css` fades/slides 150–200 ms; skeleton shimmer; number change cross-fade on totals.
- Icons: lucide, `size-4` inline, `size-5` in buttons.
- Product art (no images in data): `product-art.tsx` renders a soft gradient tile per category (furniture = warm sand→terracotta, electronics = slate→sky, none = sage→emerald) with a large lucide icon (`Sofa`, `Headphones`, `Gift`…) mapped by product id → deterministic, attractive, no external assets.
- Status badge palette (consistent everywhere): `awaiting_payment` warning + `Clock`; `failed` destructive + `XCircle` (label "Payment failed — retry"); `paid` success + `CheckCircle2`; `expired` muted + `TimerOff`; `refund_pending` info + `Loader2 animate-spin`; `refunded` info + `RotateCcw`. Order status uses outline variant, payment status filled — shown side-by-side.

shadcn components to add: `button card badge input label form select tabs sheet drawer dialog alert-dialog dropdown-menu avatar separator skeleton tooltip table scroll-area toggle-group radio-group progress sonner breadcrumb pagination command`.

## 4. Screens

### 4.1 Login `/login`

- Split layout ≥ md: left brand panel (gradient terracotta→sand, logo "Fena Shop", 3 value bullets with icons), right form card. Mobile: single column, brand header compact.
- Form (react-hook-form + zod): email, password (show/hide toggle), submit with spinner.
- **Demo accounts** card below: list of seeded customers (name, flag, currency) — click fills email & password. Note "All demo accounts use Password123!".
- Errors: inline alert. `TOO_MANY_ATTEMPTS` → alert with live countdown from `Retry-After` and explanation "Too many attempts from this device. Other devices are not affected." Submit disabled until 0.
- After login → `next` param or `/`.

### 4.2 App shell

- Sticky header, `backdrop-blur bg-background/80 border-b`: logo · nav (Shop, Orders with badge count of unpaid) · search (md+; mobile icon opens `command` dialog) · cart button (badge count, bump animation on add) · theme toggle · user menu (avatar initials, name, email, country flag + currency, completed/abandoned counters, Logout).
- Mobile: bottom-safe-area aware; nav collapses into a `sheet` menu.

### 4.3 Catalogue `/`

- Page header: "Shop" + subtitle "Prices shown in GBP excl. VAT · Delivery to 🇬🇧 United Kingdom (VAT 20%)".
- Filters row: category `tabs` (All · Furniture · Electronics · Other) + search input (debounced 300 ms) — both in URL via nuqs; result count; "Clear filters".
- Grid: 1 col (<sm) / 2 (sm) / 3 (lg) / 4 (xl). **Product card**: art tile (aspect 4/3), category chip, name (line-clamp-1), short description (line-clamp-2), price block (ex-VAT big mono, "incl. VAT £X" small), availability badge, footer: quantity stepper + "Add" button (icon `ShoppingBag`). Disabled states with reason tooltip: "Out of stock", "Not available in EUR". Backorder: info badge "Backorder — ships later".
- Empty search state: illustration + "No products match 'xyz'" + clear button. Loading: 8 skeleton cards.
- Product detail `/products/[id]`: large art, description, price breakdown, availability, quantity + add; breadcrumbs.

### 4.4 Cart drawer

- `sheet` from right (≥ md, width 420) / `drawer` from bottom (mobile). Lines: mini art, name, unit price, stepper, line total, remove (with undo toast). Footer: subtotal ex-VAT, "VAT & discounts calculated at checkout", primary "Checkout" button. Empty state with CTA "Browse products".
- Persisted per customer in `localStorage` key `fena.cart.<customerId>` (try/catch, schema-validated on read; invalid → reset).

### 4.5 Checkout `/checkout`

- Layout: `lg:grid-cols-[1fr_380px]`; summary sticky on desktop, collapsible accordion at top on mobile.
- Left cards: **Contact** (email input prefilled from session; helper "Must match your account email"), **Delivery** (read-only: flag, country, VAT rate, currency — with tooltip "Set on your account"), **Coupon** (`radio-group` of the customer's coupons as cards: code in mono, "20% off Furniture", status pill; disabled ones show reason: Expired / Already used / No furniture items in cart; plus "No coupon" option), **Items** (editable quantities).
- Right **Order summary**: lines with per-line discount chips, subtotal, discount (−, with code badge), VAT (20%), divider, **Total** large. Updates from `POST /orders/quote` (debounced 250 ms, keep previous data while fetching, subtle opacity). Warnings (insufficient stock) inline on the affected line.
- "Place order" primary full-width; shows "You'll have 10 minutes to pay" note. On success: clear cart, redirect to `/orders/[id]`, toast "Order FN-000123 created".
- Errors mapped inline: EMAIL_MISMATCH under email; COUPON_* on coupon card; INSUFFICIENT_STOCK on line.

### 4.6 Orders `/orders`

- Status tabs: All · Awaiting payment · Paid · Refunds · Expired (URL state).
- Desktop: `table` — Order (mono number + date), Items, Total, Payment status, Order status, Expires in (countdown for unpaid), chevron. Row click → detail.
- Mobile: stacked cards with the same info.
- Empty state per tab. "Load more" button (cursor).

### 4.7 Order detail `/orders/[id]`

- Header: breadcrumb, "Order FN-000123", created date, both status badges, and for unpaid a **countdown ring** (`progress` circular custom: mm:ss, turns amber < 2 min, rose < 30 s). On expiry (SSE) → animated swap to "Expired" state.
- Two-column (`lg:grid-cols-[1fr_360px]`):
  - Left: **Items** table + **Totals breakdown**; **Timeline** (vertical, icons per event, relative time with absolute tooltip): Created → Payment failed (reason) → Payment succeeded → Confirmation email queued → Retrying (attempt 2/8, error) → Sent → Refund requested → Refunded / Expired.
  - Right (sticky): **Payment simulator** card (only if `actions.canPay`): explanation "This is a payment sandbox — choose the outcome", primary button "Simulate successful payment" (`CheckCircle2`), secondary destructive-outline "Simulate failed payment" with a small select for failure reason; loading states; after failure shows alert "Payment failed: card declined. You can try again until the timer runs out." **Refund** card (if `actions.canRefund`): "Request full refund" → `alert-dialog` confirm showing amount. **Refund pending** card with spinner. **Email status** mini-card (status, attempts, link "Open Mailpit" in dev).
- All action availability comes from `actions` in API response (domain-computed).

### 4.8 System states

- `loading.tsx` skeletons that match final layout (no layout shift).
- `error.tsx`: friendly card with retry + requestId shown for support.
- `not-found.tsx`: "Order not found" with link to orders.
- Global offline/SSE disconnected indicator: small dot in header (green live / grey reconnecting).

## 5. Quality bar

- Responsive at 360, 390, 768, 1024, 1280, 1536 — no horizontal scroll, tap targets ≥ 40 px.
- Keyboard: all actions reachable, visible focus ring (`ring-primary/50`), dialogs trap focus.
- `aria-live="polite"` region announces status changes and countdown milestones (not every second).
- Color contrast AA in both themes; status never conveyed by color alone (icon + text).
- `prefers-reduced-motion` respected.
- Copy: short, friendly, British English ("Colour", "Cancelled"), currency via Intl.
- No layout shift on quote recompute (reserve space, tabular nums).

## 6. Testing (see testing skill)

- Unit: `cart-reducer`, `availability`, `status-meta`, `timeline` mapping, `money` formatting, `error-copy` exhaustiveness.
- BFF (Vitest, node env): route handlers called with a `Request`; Orders API mocked with MSW (node). Cover: cookie set/cleared on login/logout, token never in body, headers forwarded (internal token, session, client ip, idempotency key), 401 → cookie cleared (CSRF is covered by the proxy decision test), API down → 503.
- Component (Vitest + RTL + MSW): login lockout countdown, coupon picker reasons, payment simulator action matrix, checkout error mapping.
- E2E (Playwright): see skill.

# E53: real payments with Stripe (card and Pix)

The owner's decision of 2026-12-04: Stripe replaces Asaas. The owner wrote the full spec (the
E53 message, 5 PRs) and asked to proceed without questions. This document records the spec as
built, the facts checked in Stripe's documentation, and the calls made where the spec was open.

## Intent

Clients pay the one-time publishing fee with card or Pix on Stripe's hosted Checkout. The site
publishes only after Stripe confirms the payment, through a signed webhook. The browser never
decides an amount, a plan or a confirmation. Everything is built and tested in the sandbox; going
live is the owner's step.

## Goals and non-goals

- Goals: hosted Checkout (Checkout Sessions API, `mode: "payment"`, BRL); card and Pix via
  dynamic payment methods; webhook-only confirmation; staff-only refunds; revenue from live
  payments only; daily reconciliation.
- Non-goals: our own card form, subscriptions, Connect, boleto at launch, invoices (nota
  fiscal), Stripe Tax.
- Anti-goals: a payment confirmed from the browser; test money counted as revenue; a secret in
  a log, a response or the repository; any live-mode action by Claude.

## Approaches

1. **Hosted Checkout (chosen; the owner's decision).** Stripe hosts the page, handles card and Pix
   (QR code, expiry), and the platform only creates sessions and listens to webhooks. Least code
   and the smallest PCI scope.
2. Embedded Checkout: the same API with no redirect. It needs Stripe.js and a publishable key in
   the browser, and a CSP change, for no gain the owner asked for.
3. Payment Element with PaymentIntents: our own payment screen. More code, more states to own,
   and a larger PCI scope.

## Facts checked in Stripe's documentation (2026-12-04)

- Checkout Session `expires_at`: 30 minutes to 24 hours after creation (default 24 h).
- `payment_method_options.pix.expires_after_seconds`: the API reference gives **10 to 1,209,600
  seconds (14 days), default 86,400 (24 h)**. The E53 message said "60 s to 14 days, default
  4 h". The code follows the API reference; the default we send is 3,600 (1 h), as suggested.
- `excluded_payment_method_types: ["boleto"]` keeps boleto off without fixing
  `payment_method_types`, so the methods stay dynamic.
- `tax_id_collection: { enabled: true, required: "if_supported" }` asks for the CPF/CNPJ.
- `payment_intent_data.receipt_email` sends Stripe's receipt (in live mode, whatever the
  Dashboard's email settings say).
- Pix refunds: within 90 days of the payment. Pix disputes are possible only in limited cases
  (fraud) and cannot be contested.
- Pix in the sandbox: tax ID `000.000.000-00`, then "Simulate scan" to authorize or expire.
- Adaptive Pricing (converting the price to the buyer's currency) is **on by default** for new
  Checkout Sessions: seen on a sandbox session on 2026-12-04. Sessions send
  `adaptive_pricing: { enabled: false }`, so Stripe always charges BRL and the webhook can compare
  the amount and currency with the row.
- The sandbox's payment method configuration offers `card` and `pix` (boleto excluded), as checked
  on a sandbox session.
- Node SDK: `stripe@23.2.0` (published 2026-11-19), pinned.

## Design (PR 1)

- **Database** (migration `20261210000000_stripe_payments.sql`):
  - `payments.provider` accepts `'stripe'`.
  - New columns: `stripe_session_id` (unique), `stripe_payment_intent_id`,
    `method` (`card`/`pix`/`boleto`), `livemode` (not null, default false), `failure_reason`,
    `fee_cents`, `net_cents`, `expires_at`, and `checkout_attempt` (the idempotency counter).
  - `stripe_events(event_id pk, type, received_at, processed_at, error)`: RLS on, no policies,
    no grants to clients.
  - Clients keep reading their own payments, but only these columns: `id`, `site_id`,
    `purpose`, `provider`, `status`, `plan`, `amount_cents`, `created_at`, `paid_at`, `method`,
    `expires_at`, `failure_reason`. Fees, net amounts and Stripe ids stay with the server.
  - `server_begin_checkout(p_payment_id, p_now, p_seen_session_id)` claims the attempt before
    Stripe is called. Until its session is recorded (or for 10 minutes), every caller gets the
    same attempt and start, and the session's `expires_at` derives from that start. So a retry
    or a second click sends Stripe the same request under the same key and gets the same
    session. If a session was recorded after the caller read the row, it raises
    `checkout_changed` and the caller starts over once, which reuses that session.
  - `server_record_checkout(p_payment_id, p_session_id, p_expires_at, p_livemode)` stores the
    session and clears the claim. It works only while the payment is `pending`; recording the
    same session twice changes nothing.
- **Provider**:
  - `PaymentProvider` keeps its shape, with `id: "stub" | "stripe"`.
  - `paymentProvider()` returns Stripe with `PAYMENTS_MODE=stripe`, and the stub only with
    `PAYMENTS_MODE=stub` outside production (`VERCEL_ENV !== "production"`).
- **Config** (`config/pricing.ts`): a `payments` block with
  - `currency: "brl"`
  - `pixExpiresAfterSeconds: 3600`
  - `checkoutExpiresAfterSeconds: 3600` (at least 1,800)
  - `boletoEnabled: false`
- **Stripe env** (`lib/payments/stripe-env.ts`):
  - `STRIPE_SECRET_KEY` must start with `sk_test_`, `sk_live_`, `rk_test_` or `rk_live_`.
  - `STRIPE_WEBHOOK_SECRET` must start with `whsec_`.
  - The expected `livemode` comes from the key's prefix. A live key is refused unless
    `VERCEL_ENV=production` and the owner set `STRIPE_LIVE=on`.
  - A stored session of the other mode (`cs_test_` with a live key) is never read or reused,
    and a created session whose `livemode` differs from the key's is never recorded.
  - Errors name the variable, never its value. The check runs at startup (instrumentation)
    when `PAYMENTS_MODE=stripe`.
  - No `NEXT_PUBLIC_` key: hosted Checkout needs none.
- **Session parameters** (`lib/payments/checkout-params.ts`): a pure function that builds the
  Checkout Session parameters from the payment row, so it can be tested without Stripe.
  - `mode: "payment"`, `ui_mode: "hosted_page"`, `locale: "pt-BR"`.
  - `line_items[0].price_data`: `currency` is `brl`, `unit_amount` is the row's `amount_cents`,
    and `product_data.name` is "Site BrotaSites — Plano <nome>".
  - `client_reference_id` is the payment id, and `metadata` is `{ payment_id, site_id, plan }`
    (also on `payment_intent_data.metadata`).
  - `customer_email` and `payment_intent_data.receipt_email` are the account's email.
  - `tax_id_collection` is on, Pix gets `expires_after_seconds`, boleto is excluded unless
    enabled, and `expires_at` is set.
  - `success_url` and `cancel_url` lead to `/meus-sites/<site>/pagamento?p=<id>&volta=ok|cancelado`.
- **Route** `POST /api/payments/[id]/checkout`, for the owner of the site:
  - It reads the payment and its site with the admin client. Anyone who is not the owner gets 404.
  - The payment must be `pending` and `provider = 'stripe'`.
  - If the row has an open, unexpired session, the route returns that session's URL, so a double
    click creates nothing new.
  - A `complete` session answers 409: "being confirmed" when `payment_status` is `paid` (a card
    before the webhook), "Pix waiting" when `unpaid`.
  - Otherwise it expires the open sessions of the site's other pending Stripe payments (after a
    plan switch), failing closed: if one cannot be expired, 503; if one is a waiting Pix, 409. Then it creates a session with the idempotency key
    `checkout-<payment id>-<attempt + 1>` and records it.
  - It returns `{ url }`. The amount and the plan come only from the row: the body is ignored.
- **Stub route**: `confirm-stub` stays, but only with `PAYMENTS_MODE=stub` outside production.

## Left to later PRs (as in the spec)

- The webhook and confirmation, including an "awaiting Pix" state (PR 2). From the PR 1 review,
  PR 2 must also define the exit from a waiting Pix: on `async_payment_failed` (or the Pix
  expiring), the payment stays `pending` with `stripe_session_id` cleared, so "Pagar" opens a
  new session; and it must set `expires_at` to the Pix code's own expiry.
- Expiring the old plan's session at the plan switch itself (the approve route), not only when
  the new plan's checkout opens (PR 3, with the payment page).
- The admin "Saúde" check already reads payments as the server runs them (PR 1); revenue and
  services still read `asaas` until PR 4.
- The payment screen (PR 3).
- Refunds, revenue and reconciliation (PR 4).
- Docs and the go-live checklist (PR 5).

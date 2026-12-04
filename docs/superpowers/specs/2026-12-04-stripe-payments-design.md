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
- `payment_method_options.pix.expires_after_seconds`: Stripe's pages disagree. The Checkout
  Sessions API reference gives 10 to 1,209,600 seconds, default 86,400; the Pix guide
  (docs.stripe.com/payments/pix/accept-a-payment, read 2026-12-04 for PR 2) gives **60 to
  1,209,600 seconds, default 14,400 (4 h)**, as the E53 message said. We send 3,600 (1 h),
  valid under both.
- Hosted Checkout with Pix stays open while the client pays in the bank app and redirects when
  the payment reaches a final state; a session can also complete with `payment_status: unpaid`
  (async). The webhook handles both.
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

## Design (PR 2: the webhook)

- **Route** `POST /api/payments/stripe/webhook`. Reads the raw body (`request.text()`), verifies
  `stripe-signature` with `STRIPE_WEBHOOK_SECRET` through the SDK (`constructEvent`), and answers
  400 on a missing or wrong signature, 404 when payments are not Stripe, 503 without valid keys.
  An event of the other mode than the key (test vs live) is answered 200 and ignored.
- **Once per event**: `server_stripe_event_claim(event_id, type)` inserts the event, or reopens
  it if an earlier try failed; an event already processed is answered 200 with nothing done.
  `server_stripe_event_done(event_id, processed, error)` closes it.
- **Nothing is trusted from the event body**: the session, charge or dispute is fetched again
  from Stripe's API. A session must carry `client_reference_id` = `metadata.payment_id` (a UUID),
  the key's `livemode`, and, to be paid, the row's `amount_cents` in `brl` (checked in SQL).
- **Events**:
  - `checkout.session.completed` and `checkout.session.async_payment_succeeded` with
    `payment_status: paid`: the payment is paid (method, PaymentIntent, fee and net from the
    charge's balance transaction or null) and publishing starts, through `server_confirm_payment`.
  - `checkout.session.completed` with `unpaid` (a Pix or boleto waiting): method and the Pix
    code's own expiry are stored; the payment stays pending.
  - `checkout.session.async_payment_failed` and `checkout.session.expired` (of the recorded
    session only): the payment stays pending, its session, method and expiry are cleared and
    `failure_reason` says why (`pix_expired`, `session_expired`), so "Pagar" opens a new session.
  - `charge.refunded` (fetched): fully refunded → `refunded`, an open refund request is closed
    and the owner gets the in-site notice; a partial refund is recorded as a problem.
  - `charge.dispute.created` (fetched): `disputed_at` and the dispute id are stored; "Hoje"
    shows it as urgent.
- **Problems are not retried**: a mismatch (reference, mode, amount, currency), a payment that
  is unknown, or money arriving on a payment that is no longer pending closes the event with its
  code in `stripe_events.error`; "Hoje" lists those events (7 days) for the team. A failure while
  processing (database or Stripe down) answers 500, so Stripe retries.
- **Money the team must hear about** (from the PR 2 review): money for a site that already has a
  paid publishing payment, or from another PaymentIntent on a paid payment (`duplicate_payment`),
  and a payment that could not start publishing (`paid_not_publishing`) are recorded as paid and
  shown in "Hoje" as urgent. A session with neither our reference nor our metadata (a Payment
  Link, a dashboard charge) is left alone. A failure Stripe stopped retrying (3 days) stays in
  "Hoje", urgent, until someone resends the event from Stripe's dashboard.
- Left for later: `charge.dispute.closed` (a dispute stays in "Hoje" 120 days, PR 4); a refund
  made in Stripe's dashboard marks the payment refunded and notifies the owner but writes no
  team decision and keeps the site online (PR 4 owns refunds); the webhook endpoint must be
  registered on the platform's own host (`https://brotasites.com.br/api/payments/stripe/webhook`;
  `www.` and the old Vercel address redirect, and Stripe does not follow redirects), in PR 5's
  owner steps.
- Tests run on fixtures (Stripe-shaped objects) with injected dependencies; the signature test
  uses the SDK's own `generateTestHeaderString`, offline.

## Design (PR 3: the payment page)

- **The server says the mode.** `pagamento/page.tsx` becomes a server component that reads
  `paymentProvider()` and hands `mode` ("stripe", "stub" or null) to the client screen. The test
  button exists only when the mode is stub (never in production, by `paymentProvider`) and the
  row's provider is stub; "Pagar" exists only when both are Stripe. Anything else says payments
  are not on, or asks to approve again.
- **The screen only reads.** A pure function, `paymentView(row, volta, now)`
  (`lib/payments/payment-view.ts`), turns the payment row the owner may read (status, provider,
  method, `expires_at`, `failure_reason`) into one state. `volta` (from Stripe's return
  address) only chooses words; it never makes a payment paid. States:
  - `paid` and `refunded` (and any other closed status): a notice with the way to the site.
  - `pix_waiting`: pending, method `pix` or `boleto`, `expires_at` in the future. Shows until
    when the code is valid and that the page updates by itself.
  - `confirming`: pending, back with `volta=ok`, nothing from the webhook yet.
  - `expired`: pending with `failure_reason` (`pix_expired`, `boleto_expired`,
    `session_expired`): "Tentar de novo" opens a new Checkout.
  - `cancelled`: pending, back with `volta=cancelado`: nothing was charged; "Pagar" again.
  - `ready`: anything else pending: plan choice and "Pagar".
- **Polling, no fake progress.** In `pix_waiting` and `confirming` the screen re-reads the row
  (every 4 s for 2 minutes, then every 15 s, only while the tab is visible) and shows the real
  state. After 2 minutes of `confirming` it says it is taking longer than usual and that the
  status also shows in Meus sites, so the page can be closed. No bar, no percentage.
- **Plan switch** is blocked while a Pix waits or a payment is being confirmed (the radios are
  disabled with the reason). The approve route, when it answers a new Stripe payment, expires
  the open sessions of the site's other pending Stripe payments, best effort: the checkout route
  still fails closed (PR 1).
- **Pagar** posts to `/api/payments/[id]/checkout` and goes to the `url` it answers
  (`window.location.assign`); a 409 shows the server's message and re-reads the row.
- **Legal**: the payment summary keeps the 7-day withdrawal text and links to the Terms; the
  privacy policy names Stripe (cards and Pix typed on Stripe's page; the platform stores the
  amount, method, date and Stripe ids, never card data); the Terms say payments go through
  Stripe; `docs/legal-compliance.md` gap 3 is updated (refund button comes in PR 4).
- **Accessibility**: one `h1`, state changes announced through a polite live region, buttons of
  at least 44 px, focus visible, no information by color alone, works at 320 px wide.

## Design (PR 4: refunds, revenue, reconciliation)

Checked in Stripe's documentation on 2026-12-04 (`/payments/pix`, `/refunds`): a Pix payment can
be refunded within 90 days of the payment, usually arrives in minutes, and a Pix refund cannot be
cancelled. A refund can be `pending`, `requires_action` (Stripe emails the customer for bank
details: boleto), `succeeded`, `failed` or `canceled`; a failed refund comes back to the balance
and Stripe sends `refund.failed`.

- **Refund button (staff only).** On a site's page in the team panel, a withdrawal request of a
  Stripe payment gets "Reembolsar na Stripe", with a confirmation that names the amount. The
  route (`POST /api/admin/sites/[id]/decide`, action `refund_stripe`) reads the request and its
  payment on the server, refuses a payment that is not Stripe's, one of the other mode (test
  versus live key), and a Pix paid more than 90 days ago (then the team returns the money
  another way and uses "Marcar como devolvido"). It creates the full refund with the idempotency
  key `refund-request-<id>`, so a double click or a retry never refunds twice. Accepted by Stripe
  (`pending`, `requires_action` or `succeeded`), the request is marked refunded through
  `server_refund_done` (payment refunded, team decision, client notice), the refund id goes in
  the note, and the audit gets `refund_done` with the refund id. `failed` or `canceled` change
  nothing and say so. Stripe's message is never shown or logged.
- **A refund made in Stripe's dashboard** (no withdrawal request): `server_stripe_refunded` now
  records it as a refund request of kind `team`, already refunded, so revenue subtracts it and
  the site's page lists it, and tells the team. The site stays as it is: taking it offline is the
  team's decision (with reason "payment"), never automatic.
- **Disputes.** `charge.dispute.created` also tells the team. `charge.dispute.closed` records the
  outcome (`won`, `lost`, `warning_closed`) and when; a lost dispute stays in "Hoje".
- **Revenue and services count only real payments.** `/admin/receita` and Serviços read Stripe
  payments with `livemode = true` only; test payments never count. The service id `asaas`
  becomes `stripe` (its one gap row in production is removed by the migration).
- **Daily reconciliation** (Trigger.dev schedule `stripe-reconcile`, calling
  `/api/cron/stripe-reconcile` with the cron secret). For the key's mode, it compares the last 35
  days of Stripe payments with Stripe: a pending payment whose session Stripe says is paid
  (`paid_not_recorded`), a paid one Stripe fully refunded (`refund_not_recorded`), a refunded
  one Stripe did not refund in full (`refund_missing`, for example a failed refund), and amounts
  that differ (`amount_mismatch`). Each finding is kept in `stripe_reconciliation` (open until a
  later run no longer sees it) and shows in "Hoje" as urgent, so the daily alert email carries
  it. It reports; it never changes a payment.
- **Limits.** The checkout and Pix routes count per IP and per account (`payments`: 60 per IP
  and 30 per account an hour), like the other owner routes.
- **Asaas goes from the code** (`PAYMENTS_MODE=asaas`, the `asaas` service, the panel's words)
  and from `CLAUDE.md`; the rest of the docs in PR 5.

# E54 — Yearly renewal paid from the dashboard (design)

Spec: the owner's E54 prompt (2026-12-08). The owner's standing rule is to proceed without
questions, so every call below that the prompt did not fix is marked **(my call)**.

## Intent

A published site is paid for its plan's hosting months (12). To keep it online after that, the
client pays the plan's yearly renewal (`renewalPerYear`: Essencial 79, Completo 149, Premium 249)
from the dashboard. This must exist, and be tested, before managed domains are registered for
real: a registered domain whose site is never renewed would lapse at BrotaSites' cost.

## Goals

- A one-off Stripe Checkout payment per year (no subscription, no saved card), card and Pix,
  amount from the plan on the server.
- Renewing early never loses days: each renewal covers 12 months from the current end.
- At most one renewal ahead: the window opens 60 days before the end and stays open through the
  grace period; a paid renewal moves the end 12 months on, which closes the window.
- A renewal paid during the grace period puts the site back to `live`.
- A refunded renewal stops counting: the end goes back.

## Non-goals (this PR)

- Screens and notices (PR 2), the routine that moves `live → grace → offline` (PR 2), revenue
  panel lines for renewals (PR 2), the withdrawal button for a renewal (PR 2).

## Approaches

1. **Explicit period on each renewal row (chosen).** `payments.covers_from/covers_until`; the
   end is the latest of the publishing's end and the paid renewals' `covers_until`. A unique
   index on `(site_id, covers_from)` for pending or paid renewals makes a double renewal
   impossible in the database, and a refund drops out of the max on its own.
2. Count paid renewals (today's `siteTermsOf`: publishing + 12 months × count). No period to
   check against, so two concurrent opens could both be paid; a refunded early renewal is
   indistinguishable from a late one. Rejected.
3. A `sites.hosting_until` column updated on each payment. A second source of truth that a
   refund or a fix by hand can leave stale. Rejected.

## Design

- `config/limits.ts` `renewal: { months: 12, opensDaysBefore: 60, graceDays: 30 }`.
  `graceDays: 30` follows the suggestion in `docs/abuse-and-content.md` ("to define, suggestion
  30 days") **(my call)**.
- Pure `renewalWindow(terms, now)` in `lib/renewal.ts`: `not_paid`, `withdrawn`, `too_early`
  (with the date it opens), `too_late`, or `open` with `coversFrom` (= current end) and
  `coversUntil` (+12 months).
- `siteTermsOf` reads `covers_until` of paid renewals (max), falling back to the old count only
  for a row without a period (none exist in production).
- `server_renewal_open(p_site_id, p_owner_id, p_plan, p_amount_cents, p_covers_from)`
  (service only): checks the owner, the site's status (`live`, `grace`, or `offline` taken by
  the owner or the system, never the team's), the paid publishing with the same plan, that no
  paid renewal already covers past `p_covers_from` (stale request), then returns the pending
  renewal for that period or inserts it (`covers_until` = from + 12 months, computed in SQL).
  A paid one for the period answers `already_paid`.
- `POST /api/sites/[id]/renewal/checkout`: the owner, rate limit, the window, the function above,
  then the E53 `createOrReuseCheckout`. The product reads "Renovação BrotaSites — Plano <nome> —
  12 meses", metadata carries `purpose: "renewal"`, and Stripe sends the client back to the
  site's page (`/meus-sites/<site>?p=<payment>&volta=ok|cancelado`) **(my call; PR 2 draws the
  states there)**.
- E53's "expire the other open sessions" looks only at payments of the same purpose, so opening
  a renewal never expires a publishing session and the reverse.
- `server_confirm_payment`: a paid renewal of a site in `grace` puts it back to `live` with a
  site event. The webhook then sets the Worker's KV state back to `active` (idempotent, read
  from the database, so a repeated event does nothing new).
- The daily reconciliation already reads every Stripe payment whatever its purpose; a test pins
  that.

## Left to the builder

Names of helpers, error copy (pt-BR, plain), test layout.

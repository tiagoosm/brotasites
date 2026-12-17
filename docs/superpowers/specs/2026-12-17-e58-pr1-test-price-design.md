# E58 PR 1: temporary test price of R$ 1 (design)

## Intent
The owner wants to check, with the least money possible, that a real payment goes through end
to end (Checkout, webhook, publishing, refund). For a short while every plan charges R$ 1.
Nothing public may advertise R$ 1 as an offer, and the price must be easy to revert and hard to
forget.

## Goals
- The server charges R$ 1 for any plan while the test price is on (`planAmountCents`).
- The site's payment screen shows R$ 1 with a clear "Preço de teste" mark.
- The home page, the terms, the help answers and `planPriceList()` keep the normal prices.
- `pnpm check:launch` prints a prominent "preço de teste ativo" warning.
- The team panel shows a fixed "Preço de teste ativo" notice.
- `docs/owner-steps.md` says how to revert, with the exact line, and that a real-money test
  needs Stripe's live mode (the owner's step).

## Non-goals
- No change to keys, Stripe mode, webhook or environment variables.
- Renewals (`renewalPerYear`) keep their price.
- No production block: the owner tests in production.

## Constraints checked
- Stripe minimum charge in BRL is R$ 0.50 for cards (docs.stripe.com/currencies, "Minimum
  charge amount by currency") and for Pix (docs.stripe.com/payments/pix, "Transaction limits"),
  checked 2026-12-17. R$ 1 is accepted.
- Stripe's fee on R$ 1 may be close to the amount itself: to verify in the account.
- `server_create_payment` reuses a pending payment only when plan, provider and amount match
  (migration 20261201000000), so a pending R$ 197 row stays as it was and the next approval or
  plan switch records a new R$ 1 payment.

## Approaches
1. `launchPrice: 1`: shows R$ 1 on the home page and in the terms as a launch offer. Rejected.
2. **A separate `testPrice` field** read only by `planAmountCents` and the payment screen
   (chosen): public pages untouched, one field to revert.
3. An environment variable: rejected, the owner asked for no environment change.

## Design
- `Plan.testPrice: number | null`; `testPrice: 1` in the three plans, each with the comment
  `TEMPORÁRIO (E58): preço de teste. Reverter para null.`
- `planPrice(id)` = `testPrice ?? launchPrice ?? price` (what the client pays today);
  `planAmountCents` follows it. New `testPriceActive()` = some plan has `testPrice !== null`.
- `planPriceList()` and the home page read `launchPrice`/`price` only, as today.
- Payment screen: the plan options show `planPrice(id)`; with the test price on, a line
  "Preço de teste" sits by the amount in the summary.
- Admin: `AdminShell` notice "Preço de teste ativo: todos os planos cobram R$ 1. Para voltar
  ao normal, ponha `testPrice: null` nos três planos em `config/pricing.ts`."
- `scripts/launch/requirements.mjs`: `testPrices(source)` reads `testPrice:` and `price:` from
  `pricing.ts` text; `check-launch.mjs` prints the warning at the top when any is set. A test
  parses the real `pricing.ts` so the reader breaks if the file's shape changes.

## Left to the builder
Exact wording of the notices (pt-BR, plain), test file placement.

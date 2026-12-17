# E58 PR 1: test price Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every plan charges R$ 1 for a while, shown only on the payment screen, with warnings that make it hard to forget.

**Architecture:** A `testPrice` field in `config/pricing.ts` read by `planPrice`/`planAmountCents` and the payment screen; public texts keep reading `launchPrice`/`price`. A text reader in `scripts/launch/requirements.mjs` lets `check:launch` warn; the admin shell shows a notice.

**Tech Stack:** TypeScript, Next.js, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-e58-pr1-test-price-design.md`

## Global Constraints
- No change to keys, Stripe mode, webhook or environment variables.
- The amount charged is computed on the server (`planAmountCents`), never from the browser.
- Public pages (home, terms, help, `planPriceList()`) never show R$ 1.
- Comment on each line: `TEMPORÁRIO (E58): preço de teste. Reverter para null.`
- Product copy in pt-BR; code and docs in English.

## Review Focus
- A plan switch on the payment page while the test price is on records a new R$ 1 payment (server recomputes): covered by `planAmountCents` test plus the e2e of the payment screen.
- `formatBRL(1)` reads "R$ 1" (no decimals): asserted in pricing test.
- `check:launch` reader on a pricing file with every `testPrice: null` prints nothing: scripts test.
- The home page price section still shows R$ 197/297/497 with the test price on: e2e or unit assertion.
- Renewal prices unchanged: pricing test.

---

### Task 1: testPrice in pricing

**Files:** Modify `apps/platform/src/config/pricing.ts`, `apps/platform/src/config/pricing.test.ts`

**Interfaces:** Produces `Plan.testPrice: number | null`, `planPrice(id)` = `testPrice ?? launchPrice ?? price`, `testPriceActive(): boolean`.

- [ ] Test: `testPrice` is 1 in the three plans; `planPrice` → [1,1,1]; `planAmountCents` → [100,100,100]; `testPriceActive()` true; `planPriceList()` still "Essencial R$ 197, Completo R$ 297 ou Premium R$ 497"; renewals unchanged; `formatBRL(1)` is "R$ 1".
- [ ] Run, see it fail; implement; run, see it pass; commit.

### Task 2: payment screen and admin notice

**Files:** Modify `payment-screen.tsx`, `app/(app)/admin/layout.tsx`; e2e in `apps/platform/e2e/`.

- [ ] Plan options show `formatBRL(planPrice(id))`; with `testPriceActive()`, the summary shows "Preço de teste" next to the amount.
- [ ] Admin notice (role="note") "Preço de teste ativo: todos os planos cobram R$ 1." with how to revert.
- [ ] e2e: payment screen shows R$ 1 and "Preço de teste"; home price section still shows R$ 297 and no "R$ 1".

### Task 3: check:launch warning and docs

**Files:** Modify `scripts/launch/requirements.mjs`, `scripts/launch/requirements.test.mjs`, `scripts/check-launch.mjs`, `docs/owner-steps.md`, `docs/product.md`.

**Interfaces:** `testPrices(text: string): { plan: string, testPrice: number, price: number }[]` (only plans with a numeric testPrice); `testPriceWarning(list): string | null`.

- [ ] Test on a fixture (one plan with `testPrice: 1`, one with `null`) and on the real `pricing.ts` (three entries, price 197/297/497).
- [ ] `check-launch.mjs` prints the warning first, with the revert line.
- [ ] Owner steps: live mode needed for real money, R$ 1 refundable by "Desistir", revert line.

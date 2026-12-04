# E52 PR 5: Revenue and profit, Quality, Funnel trends: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three admin pages with one day/week/month switch and the panel's chart pattern: Receita e lucro (`/admin/receita`), Qualidade (`/admin/qualidade`), Tendências do funil (`/admin/funil`).

**Architecture:** One route `GET /api/admin/trends?periodo=dia|semana|mes` reads raw rows for the window (service role, each source on its own) and hands them to pure functions in `lib/admin/trends.ts`, which bucket them in São Paulo time and compute revenue, costs, profit and quality numbers. The pages draw the answer with a generic `BarChart` (extracted from `UsageChart`, which becomes a wrapper).

**Tech Stack:** Next.js App Router, Supabase (service role), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-admin-panel-design.md` (PR 5 outline).

## Global Constraints

- No invented number: each value is real, "estimado" (labelled) or "Sem dados ainda".
- Stub payments are tests, never revenue. Revenue counts only `provider = 'asaas'`. Until `PAYMENTS_MODE=asaas` or an Asaas payment exists, revenue reads "Sem dados ainda: os pagamentos reais começam quando o Asaas for ligado." and profit is not computed; costs still show.
- Costs are in US$; the R$ value is an estimate from `usdToBrlEstimate` (config/limits.ts) and is labelled so. Profit in R$ is therefore "estimado" whenever there is any cost.
- AI cost comes from `ai_spend`; other services from `service_usage_snapshots.cost_usd` (service `ai` excluded, so AI is never counted twice).
- One period switch for the whole page; the choice lives in the address (`?periodo=`), so a reload or a shared link keeps it.
- pt-BR copy, 44 px targets, the `docs/ux-laws.md` checklist, `dataviz` rules (one hue, thin bars, zero line, table view, no dual axis).
- No migration: every read uses existing tables.

## Review Focus

1. A bucket with no rows vs a source that could not be read: zero bars vs "Não deu para ler" (never a silent 0).
2. Week and month buckets across a month/year boundary and in São Paulo time (a payment at 01:00 UTC belongs to the previous São Paulo day).
3. Month-to-date service costs (`period: month`) counted once: only the increase since the previous snapshot of the same month is attributed to a day.
4. A refund of a stub payment never lowers revenue; a refunded Asaas payment counts in gross and in refunds.
5. Negative profit draws below the zero line and says "prejuízo" in words, not only by colour.

---

### Task 1: Buckets and aggregation (`lib/admin/trends.ts`)

**Files:** Create `apps/platform/src/lib/admin/trends.ts`, test `trends.test.ts`.

**Produces:**
- `type TrendPeriod = "dia" | "semana" | "mes"`; `parsePeriod(raw: string | null): TrendPeriod` (default "dia").
- `buckets(period, today: string /* YYYY-MM-DD SP */): Bucket[]` with `Bucket = { key, label, first, last }` (São Paulo days, inclusive): 30 days, 12 weeks (Monday start, label "dd/mm"), 12 months (label "mmm/aa" in pt-BR).
- `spDay(iso: string): string` São Paulo day of an instant.
- `countBy(buckets, days: string[]): number[]`, `sumBy(buckets, rows: {day, value}[]): number[]`.
- `serviceCostIncrements(rows: {service, metric, day, costUsd, period}[]): {day, value}[]` (month/now periods: increase since the previous snapshot of the same month; day period: the value).
- `revenue({ enabled, payments, refunds, buckets })` → per bucket `{ gross, refunds, net }` in cents, or null when not enabled.
- `profitRows(net cents | null, costUsd, published)` → `{ costBrl, profitBrl | null, marginPerSiteBrl | null, quality }`.
- `reviewHours(built: {siteId, at}[], approvals: {siteId, at}[])` → `{day, value}[]` (hours, one per approval, dated by the approval).

Tests: each Review Focus line 1–5 has its test here (5 is the `loss` flag in `profitRows`).

### Task 2: Reader and route

**Files:** Create `apps/platform/src/lib/server/trends.ts`, `app/api/admin/trends/route.ts`; test in `lib/server/trends.test.ts` with a fake reader.

- `loadTrends(db, period, env, today?)`: one read per source, each in try/catch; a failing or truncated (10,000 rows) source is listed in `unreadable` / marks its series `estimado`. Answer: `{ period, buckets, revenue | null, revenueMissing, costs, profit, published, created, built, aiUsd, failures, reviewHours, changes, approvals, unreadable }`.
- Route: `requireAdmin`, `parsePeriod`, `json`, 503 on a thrown read.

### Task 3: Chart and pages

**Files:** `components/admin/bar-chart.tsx` (generic, negatives below a zero line), `usage-chart.tsx` (wrapper), `components/admin/period-switch.tsx`, `app/(app)/admin/{receita,qualidade,funil}/page.tsx`, `lib/admin/nav.ts` (+ test).

- Nav: "Clientes e receita" pages Receita (first) and Contas; new section "Qualidade" (`/admin/qualidade`), under "Mais" on the phone; "Funil" pages Tendências (`/admin/funil`) and Números (`/admin/visao-geral`).

### Task 4: e2e, screenshots, docs

- e2e mock of `/api/admin/trends` in `e2e/support/supabase.ts`; `admin-trends.spec.ts`: revenue "Sem dados ainda" with stub payments, a period switch updates the address, negative profit text, a source that could not be read, phone layout with no sideways scroll, axe.
- Screenshots in `docs/screenshots/e52-*-pr5-*.png`; `docs/owner-steps.md`, `docs/launch-status.md`.

# E52 PR 3: Serviços (base) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/admin/servicos` answers in seconds how much each service (AI, Supabase, Cloudflare) is using against its limit, what that costs in R$ (USD alongside), and how it moved over the last 30 days.

**Architecture:** Collectors live in the platform (`lib/server/services/*`), each a `ServiceCollector` that returns `UsageSnapshot`s for one day. A runner upserts them into `service_usage_snapshots` keyed by (service, metric, day), so a second run on the same day replaces values. The daily keep-alive cron runs it; a Trigger.dev scheduled task calls `/api/cron/services` as a second, optional schedule; the page's "Atualizar agora" runs it on demand. Limits and prices live in `config/services.ts` with the date each value was checked.

**Tech Stack:** Next.js App Router, Supabase (service role, RPC), Trigger.dev `schedules.task`, Cloudflare GraphQL Analytics API (`fetch`, read-only token), Vitest, Playwright + axe. No new dependency: the chart is inline SVG.

**Spec:** `docs/superpowers/specs/2026-12-03-admin-panel-design.md` (PR 3 line: `service_usage_snapshots` RLS team only, `ServiceCollector`, daily Trigger.dev task, Cloudflare billable usage with a read-only token, AI and Supabase collectors, page and summary; values in R$ with USD alongside; each card with usage bar, 80 %/100 % alerts, 30-day chart, "atualizar agora"; one chart pattern for the panel, `dataviz` skill before it).

## Global Constraints

- Code, comments and commits in English; UI strings in pt-BR.
- Every number is "real", "estimado" or "sem dados"; a metric that could not be read is never shown as 0.
- Prices and limits only from official docs with `checkedOn`; anything not checked is `toVerify: true` and the UI says "a verificar".
- Cloudflare values from CLAUDE.md (checked 2026-10-25). Supabase Free limits checked 2026-12-03: database 500 MB per project, storage 1 GB, 50,000 MAU. KV limits and the GraphQL dataset names are "to verify" (developers.cloudflare.com not reachable from this session).
- No real call to Cloudflare in tests (fake `fetch`). The token never reaches the browser, a log or a response; logs carry codes only (`services/cloudflare: http_403`).
- 44 px targets, axe clean, no sideways scroll at 375 px; reuse `AdminPage`, `Card`, `EmptyState`, `ErrorState`, `ConfirmAction`, `formatUsd`, `formatBrlEstimate`.

## Review Focus

1. Cloudflare token missing or refused (401/403) → Cloudflare metrics read "sem dados" with the reason; the AI and Supabase cards still render and are still saved.
2. A collector throws → the run continues with the others; its metrics are listed as `missing`, nothing is written as 0.
3. "Atualizar agora" pressed twice quickly → the second call is refused for 5 minutes (429 `too_soon`), no double run.
4. A day with no snapshot in the 30-day window → a gap in the chart, not a zero bar.
5. A metric without a limit (month-to-date AI spend) → no bar and no alert, only the value.

---

### Task 1: Config and pure rules (TDD)

**Files:**
- Create: `apps/platform/src/config/services.ts`, `apps/platform/src/lib/admin/services.ts`
- Test: `apps/platform/src/lib/admin/services.test.ts`

**Interfaces (produces):**
- `type ServiceId = "ai" | "supabase" | "cloudflare"`
- `type MetricUnit = "usd" | "bytes" | "count"`
- `type Quality = "real" | "estimado"`
- `interface MetricConfig { key: string; label: string; unit: MetricUnit; limit: number | null; period: "day" | "month" | "now"; overageUsdPerUnit: number | null; toVerify?: boolean }`
- `interface ServiceConfig { id: ServiceId; name: string; plan: string; checkedOn: string | null; source: string; metrics: MetricConfig[] }`
- `services: ServiceConfig[]` (order ai, supabase, cloudflare), `ALERT_RATIO = 0.8`
  - ai: `spend_today` (usd, limit from `aiBudget().dailyBudgetUsd`, filled at read time, so `limit: null` here plus `limitFrom: "aiBudget"`), `spend_month` (usd, no limit).
  - supabase (checkedOn "2026-12-03"): `db_bytes` 500 MB (500 × 1024²), `storage_bytes` 1 GB, `mau` 50,000; overage $0.125/GB, $0.021/GB, $0.00325/MAU. `egress` listed with `limit` 5 GB and `toVerify` (no collector: "sem dados").
  - cloudflare (checkedOn "2026-10-25"): `workers_requests` 100,000/day, `r2_storage_bytes` 10 GB ($0.015/GB-month), `r2_class_a` 1,000,000/month ($4.50/M), `r2_class_b` 10,000,000/month ($0.36/M), `saas_hostnames` 100 ($0.10 each), `kv_operations` `toVerify`.
- `interface UsageSnapshot { service: ServiceId; metric: string; day: string; value: number; limit: number | null; costUsd: number | null; quality: Quality }`
- `usageLevel(value: number, limit: number | null): "ok" | "alert" | "over" | "none"` (≥ 0.8 alert, ≥ 1 over, null limit → none)
- `overageUsd(value: number, limit: number | null, perUnit: number | null): number | null` (0 under the limit; null if either is null)
- `seriesFor(rows: UsageSnapshot[], metric: string, days: number, today: string): Array<{ day: string; value: number | null }>` (one entry per day, null where missing)

- [ ] Step 1: failing tests: `usageLevel(79,100)`=ok, `(80,100)`=alert, `(100,100)`=over, `(5,null)`=none; `overageUsd(600*MB, 500*MB, 0.125/GB)` ≈ 0.0122, under limit = 0, `perUnit null` = null; `seriesFor` with days 01 and 03 present over 3 days gives `[v, null, v]`; every service config has `checkedOn` or every metric `toVerify`.
- [ ] Step 2: `pnpm --filter @brotasites/platform test services` fails (module missing).
- [ ] Step 3: implement.
- [ ] Step 4: tests pass; commit "Add service limits and usage rules for the team panel".

### Task 2: Migration and SQL tests

**Files:** Create `supabase/migrations/20261206000000_service_usage.sql`, `supabase/tests/service_usage.sql`.

- Table `public.service_usage_snapshots (service text check in ('ai','supabase','cloudflare','trigger','resend','vercel','domains','asaas'), metric text check (metric ~ '^[a-z0-9_]{1,40}$'), day date, value numeric not null check (value >= 0), limit_value numeric, cost_usd numeric, quality text check in ('real','estimado'), collected_at timestamptz default now(), primary key (service, metric, day))`. RLS on; revoke all from anon, authenticated; grant select to authenticated; policy "Team reads service usage" `using (private.is_admin())`. Writes only by service_role.
- `public.server_supabase_usage()` returns jsonb `{dbBytes: pg_database_size(current_database()), storageBytes: sum((metadata->>'size')::bigint) from storage.objects, mau: count(*) from auth.users where last_sign_in_at >= date_trunc('month', now())}`; security definer, `search_path = ''`, execute only to service_role.
- [ ] SQL test: an anon/authenticated non-admin reads 0 rows and cannot insert; an admin reads; upsert on the same key replaces; `server_supabase_usage()` refused to authenticated, returns the three keys to service_role. Ends with `raise exception 'ALL CHECKS PASSED'`. Run `bash supabase/tests/local/run.sh`.
- [ ] Apply to the project with the Supabase tool (additive) and verify with `list_tables`. Commit "Store daily service usage snapshots".

### Task 3: Collectors and runner (TDD)

**Files:**
- Create: `apps/platform/src/lib/server/services/types.ts`, `ai.ts`, `supabase.ts`, `cloudflare.ts`, `run.ts`
- Test: `apps/platform/src/lib/server/services/services.test.ts`

**Interfaces:**
- Consumes: Task 1 types and `services`.
- Produces:
  - `interface CollectResult { service: ServiceId; snapshots: UsageSnapshot[]; missing: Array<{ metric: string; reason: "not_configured" | "unreadable" | "to_verify" }> }`
  - `interface ServiceCollector { id: ServiceId; collect(day: string): Promise<CollectResult> }`
  - `aiCollector(db)`: `ai_spend` today (`spend_today`, limit = `aiBudget().dailyBudgetUsd`, costUsd = value, real) and the month's sum (`spend_month`, real).
  - `supabaseCollector(db)`: `server_supabase_usage` → three snapshots; `mau` is "estimado" (last sign-in, not Supabase's billing count); `egress` always missing `to_verify`.
  - `cloudflareCollector({ accountId, token, fetch })`: one POST to `https://api.cloudflare.com/client/v4/graphql` with datasets `workersInvocationsAdaptive` (sum requests, filter date = day), `r2StorageAdaptiveGroups` (max payloadSize), `r2OperationsAdaptiveGroups` (sum requests by actionType, month to date; Class A/B split in a `R2_CLASS_A_ACTIONS` set in the file, marked to verify); `saas_hostnames` from `site_domains` count (status ≠ removed) via the db, real. Missing token/account → every GraphQL metric `not_configured`; HTTP error or `errors` in the body → `unreadable`, logged as `services/cloudflare: <code>`. Values from GraphQL are "real"; costs "estimado".
  - `collectorsFromEnv(db, env, fetch)`: the three collectors; the Cloudflare token is `CLOUDFLARE_ANALYTICS_API_TOKEN` (new, Account Analytics Read).
  - `runServiceCollection(db, collectors, day): Promise<{ saved: number; missing: CollectResult["missing"] & { service }[]; failed: ServiceId[] }>`: `allSettled`, upsert `onConflict: "service,metric,day"`; a thrown collector goes to `failed`.
- [ ] Step 1: failing tests with a fake db and fake fetch: AI values and limit; Supabase "estimado" on mau; Cloudflare without token → `not_configured`, 403 → `unreadable` and no snapshot; a good body maps to five snapshots and Class A/B split; runner with one collector throwing still upserts the others and reports it in `failed`; upsert called with the conflict key; the token string never appears in any logged line.
- [ ] Step 2: run, fail. Step 3: implement. Step 4: pass. Commit "Collect AI, Supabase and Cloudflare usage each day".

### Task 4: Schedules and routes

**Files:**
- Create: `apps/platform/src/app/api/cron/services/route.ts`, `apps/platform/src/app/api/admin/services/route.ts`, `apps/platform/src/app/api/admin/services/refresh/route.ts`, `apps/jobs/src/trigger/service-usage.ts`
- Modify: `apps/platform/src/app/api/cron/keep-alive/route.ts` (adds `services` to its answer, `.catch(() => null)`), `.env.example` (`CLOUDFLARE_ANALYTICS_API_TOKEN=`, `PLATFORM_CRON_URL=` for Trigger.dev), `apps/platform/src/lib/admin/services.ts` (response types)
- Test: route tests next to them (`route.test.ts`) following `takedown-routes.test.ts`.

**Interfaces (produces):**
- `GET /api/cron/services`: bearer `CRON_SECRET` (same `authorized` check, moved to `lib/server/cron-auth.ts` and reused by keep-alive), runs the collection for today (São Paulo date), answers `{saved, missing, failed}`.
- `ServicesAnswer { services: Array<{ id; name; plan; checkedOn; toVerify: boolean; metrics: Array<{ key; label; unit; value: number | null; limit: number | null; level; costUsd: number | null; quality: Quality | null; missingReason: string | null; series: { day; value: number | null }[] }> }>; collectedAt: string | null; usdToBrl: { rate; toVerify } }` from `GET /api/admin/services` (`requireAdmin`, 30 days of rows, latest per metric).
- `POST /api/admin/services/refresh` (`requireAdmin`): 429 `{error:"too_soon"}` if the newest `collected_at` is under 5 minutes old; else runs the collection and answers like the cron.
- `service-usage` Trigger.dev task: `schedules.task({ id: "service-usage", cron: "41 9 * * *", run })` that GETs `${PLATFORM_CRON_URL}/api/cron/services` with the bearer; without those env vars it returns `{ skipped: "not_configured" }`. The owner sets them (docs/owner-steps.md).
- [ ] Tests: cron 401 without/with wrong secret; admin routes 401/403 for non-admins; refresh 429 inside 5 min; GET marks a metric with no row as `missingReason` and never value 0. Commit "Serve service usage to the team and run it daily".

### Task 5: Page, chart, navigation

Invoke the `dataviz` skill before writing the chart (and keep its pattern for PR 4–5).

**Files:**
- Create: `apps/platform/src/app/(app)/admin/servicos/page.tsx`, `apps/platform/src/components/admin/usage-chart.tsx` (30 bars inline SVG, gaps for null, `role="img"` + `aria-label` with the summary, a visually hidden table of the values), `apps/platform/src/components/admin/service-card.tsx`
- Modify: `lib/admin/nav.ts` (Serviços: "Visão geral" `/admin/servicos` first, then Custos, Limites), `nav.test.ts`

- Card per service: name, plan, "conferido em DD/MM/AAAA" or "a verificar"; per metric: label, value (bytes in MB/GB, counts with thousands separator, USD as R$ estimado + US$), quality tag ("real"/"estimado"/"sem dados"), usage bar with the percent when there is a limit (yellow ≥ 80 %, red ≥ 100 %, text says "Perto do limite"/"Acima do limite"), the 30-day chart, cost.
- Page header actions: "Atualizar agora" (`ConfirmAction` not needed: it is safe; plain button with busy state; 429 shows "Atualizado há pouco. Tente de novo em alguns minutos.").
- Summary row on top: services at alert or over, and the month's estimated cost.
- [ ] Commit "Add the Serviços page with usage, limits and 30-day charts".

### Task 6: E2E, screenshots, docs

- `e2e/support/supabase.ts`: fake `GET /api/admin/services` (`state.services` override) and `POST .../refresh`.
- `e2e/admin-services.spec.ts`: desktop shows three cards, "sem dados" on Cloudflare when not configured, an alert badge at 85 %, refresh posts and shows the 429 message; phone: no sideways scroll; axe, contrast and targets; screenshots `docs/screenshots/e52-servicos-{desktop,phone}.png`.
- Docs: `docs/owner-steps.md` (create the read-only Cloudflare token "Account Analytics Read" and set `CLOUDFLARE_ANALYTICS_API_TOKEN` on Vercel; optional `PLATFORM_CRON_URL` and `CRON_SECRET` in Trigger.dev), `docs/launch-status.md`, `.env.example`.
- Verification: lint, typecheck, unit tests, build, SQL checks, admin e2e suites, console clean, load time noted.

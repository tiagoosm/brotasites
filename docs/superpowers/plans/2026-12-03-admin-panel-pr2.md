# E52 PR 2: Sites (No ar / Em produção / Precisam de atenção) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The "Sites" section answers in seconds which sites are live and how they are doing, which are in production and where each one is stuck, and which need the team now, with an action on each row.

**Architecture:** A pure module (`lib/admin/pipeline.ts`) holds the stages, the stuck bands and the ordering, read from `config/admin.ts`. The existing `GET /api/admin/sites` gains the "No ar" columns; a new `GET /api/admin/sites/pipeline?view=production|attention` serves the other two tabs from one query. A migration records when a site's status last changed (`status_changed_at`); rows from before it show the time as an estimate from `updated_at`.

**Tech Stack:** Next.js App Router (client pages + route handlers), Supabase (service role in admin routes), Vitest, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-12-03-admin-panel-design.md` (PR 2 line and the owner's brief: tabs, thresholds building > 20 min, in_review > 24 h, awaiting choice > 3 days with red/yellow bands; row actions retry, open review, contact the client; "No ar" columns address, plan, publish date, owner, domain state, version, last deploy, links, with filters; "Em produção" columns stage, time in stage, AI cost, rounds, last failure; reuse `lib/admin/sites.ts` and `job-failures`).

## Global Constraints

- Code, comments and commits in English; every UI string in pt-BR.
- Every number is real, estimated (says "estimado") or "sem dados"; never invented.
- No secrets or raw errors in responses or logs (log codes only, like `api/admin/today`).
- 44 px targets, axe clean (wcag2a/2aa/21aa), contrast helper clean, no sideways page scroll at 375 px.
- Admin routes: `requireAdmin()`; responses via `json`/`refuse`; `cache-control: private, no-store` comes from `json`.
- Reuse `failuresBySite` (lib/job-failures), `formatUsd`/`formatBrlEstimate`/`dateTime` (lib/admin/format), `infoFor` (lib/site-status), `AdminPage`/`EmptyState`/`ErrorState` (components/admin/ui).

## Review Focus

1. A site with `status_changed_at` null (every site before the migration): time shows "estimado" from `updated_at`, and the band still applies.
2. A site whose owner was deleted (`getUserById` fails): owner shows "sem dados", "Contatar cliente" is hidden, the row still renders.
3. One side query fails (jobs, ai_calls, domains): the list still renders and the page names what could not be read (`unreadable`), never shows zeros for it.
4. A stage without a threshold (`awaiting_approval`, the client's turn): never "stuck", never in "Precisam de atenção" by age.
5. Phone width: each table becomes a list of cards, no sideways scroll.

---

### Task 1: Thresholds and pipeline rules (pure, TDD)

**Files:**
- Create: `apps/platform/src/config/admin.ts`, `apps/platform/src/lib/admin/pipeline.ts`
- Test: `apps/platform/src/lib/admin/pipeline.test.ts`

**Interfaces (produces):**
- `config/admin.ts`: `export const stuckAfterMinutes: Partial<Record<string, number>> = { generating_directions: 20, building: 20, generating: 20, publishing: 20, in_review: 24 * 60, awaiting_direction_choice: 3 * 24 * 60 }` and `export const URGENT_FACTOR = 2` (red at twice the threshold). Comment: values checked by the owner's brief of 2026-12-03.
- `PRODUCTION_STATUSES = ["generating_directions","awaiting_direction_choice","generating","building","in_review","awaiting_approval","publishing"] as const`
- `type StageBand = "ok" | "attention" | "urgent"`
- `stageSince(row: { statusChangedAt: string | null; updatedAt: string }): { at: string; estimated: boolean }`
- `stageBand(status: string, since: string, now?: number): StageBand`
- `inStageFor(since: string, now?: number): string` → "12 min", "5 h", "3 dias" (1 dia singular)
- `needsTeam(row: { status: string; band: StageBand }): boolean` → true for `needs_attention`, `failed`, or band ≠ ok
- `sortPipeline<T extends { band: StageBand; since: string }>(rows: T[]): T[]` → urgent, attention, ok; oldest first inside a band

- [ ] Step 1: failing tests: `stageBand("building", 19 min ago)` = ok, 21 min = attention, 41 min = urgent; `in_review` 25 h = attention, 49 h = urgent; `awaiting_direction_choice` 4 days = attention, 7 days = urgent; `awaiting_approval` 30 days = ok; `stageSince({statusChangedAt:null, updatedAt:X})` = `{at:X, estimated:true}`; `needsTeam({status:"needs_attention", band:"ok"})` true, `{status:"in_review",band:"ok"}` false; sort order; `inStageFor` strings.
- [ ] Step 2: `pnpm --filter @brotasites/platform test pipeline` fails (module missing).
- [ ] Step 3: implement.
- [ ] Step 4: tests pass. Commit "Add stuck thresholds and pipeline rules for the team panel".

### Task 2: Migration `status_changed_at`

**Files:** Create `supabase/migrations/20261205000000_site_status_since.sql`.

- Column `public.sites.status_changed_at timestamptz` (nullable, no backfill: null = before this migration, shown as estimated).
- `private.touch_status_changed()` (security definer, `search_path = ''`): on insert set `now()`; on update set `now()` when `new.status is distinct from old.status`. Trigger `sites_touch_status_changed before insert or update of status`. Revoke execute from public, anon, authenticated.
- Index `sites_status_changed_idx on (status, status_changed_at)`.
- [ ] Commit "Record when a site's status last changed". Apply to the Supabase project before the merge (additive; the deployed code ignores it until then).

### Task 3: APIs

**Files:**
- Modify: `apps/platform/src/lib/admin/sites.ts` (add types), `apps/platform/src/app/api/admin/sites/route.ts`
- Create: `apps/platform/src/app/api/admin/sites/pipeline/route.ts`

**Interfaces (produces):**
- `AdminSiteRow` gains `plan: string | null; ownerEmail: string | null; domain: { host: string; state: string; source: "connected" | "order" } | null; version: number | null; lastDeployAt: string | null`.
- `PipelineRow { id; subdomain; name; status; since: string; sinceEstimated: boolean; band: StageBand; aiCostUsd: number | null; rounds: number; lastFailure: { step: string; summary: string; at: string } | null; ownerEmail: string | null; canRetry: boolean }`
- `PipelineAnswer { rows: PipelineRow[]; unreadable: string[] }`
- Sites route: after the page of rows, in parallel (each `allSettled`, failure → label in `unreadable`): owners by `db.auth.admin.getUserById` (unique ids), `site_domains` (status ≠ removed) and `domain_orders` for the ids, `jobs` kind publish status done (version = count, lastDeployAt = newest `finished_at`). Response adds `unreadable`.
- Pipeline route: `view` in `production|attention` else 400. One `sites` select of `PRODUCTION_STATUSES` + `needs_attention` + `failed`, limit 200, ordered `updated_at` asc; then `ai_calls (site_id, cost_usd)` sum per site, failed `jobs` → `failuresBySite`, owners. `production` = rows in `PRODUCTION_STATUSES`; `attention` = rows where `needsTeam`. `canRetry` = status in `needs_attention|failed` (the retry route still decides). Sorted by `sortPipeline`.
- [ ] Commit "Serve the Sites tabs from the team API".

### Task 4: Pages, shared confirm button, navigation

**Files:**
- Modify: `lib/admin/nav.ts` (sites pages: "No ar" `/admin/sites`, "Em produção" `/admin/sites/producao`, "Precisam de atenção" `/admin/sites/atencao`, "Revisão" `/admin/revisao`), `nav.test.ts`
- Create: `components/admin/confirm-action.tsx` (two-step button extracted from Hoje: `ConfirmAction({label, onConfirm})`), used by Hoje and the attention tab
- Modify: `app/(app)/admin/sites/page.tsx` → "No ar" with `AdminPage`, existing filters and search kept, the new columns, `unreadable` alert
- Create: `app/(app)/admin/sites/producao/page.tsx`, `app/(app)/admin/sites/atencao/page.tsx`, `components/admin/pipeline-table.tsx` (table at md+, cards below; band badge "Parado há…" red/yellow; "estimado" marker)
- Row actions: "Abrir" (site page, where the review is), "Tentar de novo" (ConfirmAction → `POST /api/admin/sites/{id}/retry {confirm:true}`) when `canRetry`, "Contatar cliente" (`mailto:`) when `ownerEmail`.
- Empty states: produção "Nenhum site em produção agora."; atenção "Nenhum site parado ou com falha. Tudo andando."
- [ ] Commit "Add the Sites tabs: No ar, Em produção and Precisam de atenção".

### Task 5: E2E, screenshots, docs

- `e2e/support/supabase.ts`: fake `/api/admin/sites/pipeline` (`state.pipeline` override) and the new fields on `/api/admin/sites`.
- `e2e/admin-sites.spec.ts`: desktop — tabs in order with `aria-current`; production shows stage, "estimado", AI cost; attention row retry needs confirmation and posts `{confirm:true}`; unreadable named; phone — cards, no sideways scroll; axe/contrast/targets on each tab; screenshots `test-results/e52-sites-*.png` copied to `docs/screenshots/`.
- Update existing tests whose sub-tab expectations change.
- `docs/launch-status.md`, `docs/owner-steps.md` (migration applied by Claude; nothing for the owner), README admin line.
- Verification: lint, typecheck, unit tests, build, e2e admin suites.

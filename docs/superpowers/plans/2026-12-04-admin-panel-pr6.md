# E52 PR 6: System (health, audit log, generation pause, CSV): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The "Sistema" section of the team panel: a health page with the generation pause, an audit log written by every team action, and CSV downloads.

**Architecture:** One migration adds `public.admin_audit` (append-only, team-readable only through the server) and the pause columns on `team_settings`; `claim_job` refuses AI job kinds while paused, so the pause holds even if a job is triggered from elsewhere. A server helper `recordAdminAction` is called by every mutating admin route after it succeeds. Health is a list of checks computed by pure rules (`lib/admin/health.ts`) from reads collected one by one (`lib/server/health.ts`).

**Tech Stack:** Next.js App Router, Supabase (service role), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-admin-panel-design.md` (PR 6 outline: health, audit table written by every admin action, generation pause, CSV export, polish and accessibility review).

## Global Constraints

- The pause stops the jobs that spend AI (`directions`, `build`, `generate`); `publish` keeps running, so a client who paid still goes live. New rounds of directions are refused up front (the round is not spent, the answers stay saved); jobs already queued wait and start when the pause is lifted.
- Pausing needs a reason (3 to 300 characters) and a confirmation; the page shows who paused, when and why.
- The audit log is append-only: no update or delete, not even for the server (`service_role`). It never stores e-mails, notes or anything a client wrote: action, target kind and id, and enumerations only.
- A failed audit write never undoes the action; it is reported in the server log by action name only.
- CSV: the audit log and the sites list (name, address, status, dates). No e-mail, no personal data. UTF-8 with BOM, `;` separator (Excel in pt-BR), formulas neutralised (a cell starting with `= + - @` gets a leading `'`).
- Health: every check says "ok", "atenção" or "Não deu para ler", never a silent ok.
- pt-BR copy, 44 px targets, the `docs/ux-laws.md` checklist.
- The migration is applied by me (owner's permission of 2026-12-03), after the PR's CI is green.

## Review Focus

1. Pausing twice or lifting a pause that is not on: idempotent, one audit row per real change.
2. Lifting the pause starts the jobs that waited (and only queued ones of the paused kinds).
3. A CSV cell with `=HYPERLINK(...)` (a site name a client typed) opens as text, not a formula.
4. One health source failing shows that line as "Não deu para ler" and the rest still shows.
5. The audit log never receives a note or an e-mail, even from routes whose body has one.

---

### Task 1: Migration and the pause

**Files:** `supabase/migrations/20261204000000_admin_system.sql`; `apps/platform/src/lib/server/generation-pause.ts` (+ test); `lib/server/generation.ts` (pause copy); `app/api/sites/[id]/directions/route.ts`; `lib/server/jobs.ts`.

- `admin_audit (id, admin_id, action, target_kind, target_id, detail jsonb, created_at)`; RLS on, no grants to anon/authenticated, `revoke update, delete, truncate ... from service_role`.
- `team_settings` + `generation_paused boolean default false`, `generation_paused_at`, `generation_paused_by`, `generation_pause_reason`.
- `claim_job`: skip AI kinds while paused.
- `readPause(db) -> {paused, since, by, reason} | null` (null = could not read: treat as not paused for clients, shown as unreadable to the team). `PAUSED_KINDS`.
- Directions route: 503 with `generationPaused.text` when paused. `triggerJob` unchanged (the database holds the job).

### Task 2: Audit helper and every admin action

**Files:** `lib/server/audit.ts` (+ test), each mutating route under `app/api/admin/` (catalog weights and requests, limits, services refresh, sites retry/decide/release, domains, system pause).

- `recordAdminAction(db, adminId, { action, targetKind, targetId, detail })`, detail filtered to string/number/boolean values of at most 60 characters, never `note`, `email`, `reason`.
- `AUDIT_ACTIONS` with pt-BR labels for the page.

### Task 3: Health, pause route, CSV, page

**Files:** `lib/admin/health.ts` (+ test), `lib/server/health.ts`, `lib/admin/csv.ts` (+ test), `app/api/admin/system/route.ts` (GET health + pause state + last 50 audit rows; POST pause/resume), `app/api/admin/system/export/route.ts` (GET `?tipo=registro|sites`), `app/(app)/admin/sistema/page.tsx`, nav (Sistema pages: Saúde, Catálogo).

- Checks: database, generation set up (`generationStatus`), jobs stuck, last service collection (older than 36 h = atenção), alert e-mail set up, payments mode (stub = atenção "pagamentos de teste"), second factor off = atenção.
- Resume: trigger queued jobs of paused kinds (at most 100), report how many started.

### Task 4: Verification

- Unit tests, lint, typecheck; e2e `admin-system.spec.ts` (pause with confirmation, reason required, unreadable line, CSV download, phone, axe); full e2e; screenshots; docs (`owner-steps.md`, `launch-status.md`); apply the migration.

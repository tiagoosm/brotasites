# E52 PR 4: services rest and alerts. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Serviços page also covers Trigger.dev, Resend, Vercel, domains and payments (Asaas stub). Services near or past a limit show up in "Hoje". The team gets at most one email per alert per day.

**Architecture:**
- The new services reuse the PR 3 machinery: config entries, `ServiceCollector`s and `service_usage_snapshots`. The database check already allows `trigger`, `resend`, `vercel`, `domains` and `asaas`.
- A pure rule turns the services view into "Hoje" items.
- The "Hoje" sources move out of the route into a server module, so the daily cron can build the same list.
- A digest mailer claims each alert once per São Paulo day in a new table, then sends one email through Resend's REST API.

**Tech Stack:** Next.js route handlers, Supabase (service role), Vitest, Playwright, `fetch` to `https://api.resend.com/emails`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-03-admin-panel-design.md` (PR 4 line: "Trigger.dev, Resend, Vercel, domains, Asaas stub; alerts in 'Hoje' and one email per alert per day").

## Decisions taken without the owner (standing rule: proceed without asking)

**Trigger.dev**
- Read from our own `jobs` table: runs per day and failures per day. Both are real; the source is the platform's database, not Trigger.dev.
- The Free plan's limits could not be read: trigger.dev is outside this session's network. They stay `toVerify` with a null limit, and the metrics have no alert level.

**Resend**
- Limits: 100 emails per day and 3,000 per month. Read from the owner's Resend account through the Resend MCP `get-usage` on 2026-12-04.
- No verified REST endpoint reads usage (resend.com is outside this session's network), so `emails_day` and `emails_month` stay `toVerify`.
- `alert_emails_day` counts the alert emails the platform itself sent. It is real.

**Vercel**
- The Hobby limits could not be checked: the Vercel docs search did not return them, and vercel.com is outside this session's network.
- There is no reader either. The metrics `function_invocations` and `fast_data_transfer` are `toVerify` with a null limit, and the card says so.

**Domains**
- `managed_active`: count of `domain_orders` in state `active` or `expiring`. Real, "now".
- `registrations_month`: sum of `price_usd` of orders whose `registered_at` falls in the current São Paulo month. Real; also its cost.
- `alerts_open`: count of orders with `alert` set. Real, "now".

**Payments (Asaas)**
- One metric, `payments_received`, with `needs: "asaas"`.
- "Not configured" unless `PAYMENTS_MODE=asaas`. Stub payments are never shown, so the panel reads "Sem dados ainda".

**Alerts in "Hoje"**
- New kind `service`, built from the view.
- One item per metric with level `alert` (severity `attention`) or `over` (severity `urgent`) that is not stale.
- The `ai` service is skipped: the `budget` kind already covers it.
- Link: "Ver serviços" goes to `/admin/servicos`.

**Email digest**
- Sent by the daily crons: `/api/cron/services` and `/api/cron/keep-alive`.
- It includes every "Hoje" item of severity `urgent` or `attention` not yet emailed that São Paulo day.
- Each item's `id` is claimed in `admin_alert_emails (alert_id, day)`, primary key on both, with insert … on conflict do nothing, returning the claimed ids.
- If sending fails, the claims are deleted, so the next run retries.
- No email without `RESEND_API_KEY`, `ALERT_EMAIL_TO` and `ALERT_EMAIL_FROM`; the result is "not_configured".
- The email carries titles and plain-words contexts only. Never a raw error, never a token.
- The send uses an `Idempotency-Key` header: `alerts-<day>-<sha256 of the sorted claimed ids, first 32 hex>`. Its exact retention is "to verify".

**"Hoje" sources**
- Move to `lib/server/today.ts` as `collectToday(db)`.
- The budget source reads `ai_spend` for `saoPauloDay()` with the service role. This replaces the session RPC `admin_overview`, which a cron has no session for. It is the same figure: `coalesce(usd, 0)` for `br_day(now())`.

## Global Constraints

- pt-BR product copy; English code and docs. Every number is real, estimado or "sem dados"; no invented numbers.
- No secret in the browser, in logs or in route answers. Logs carry codes only, for example `alerts/email: http_403`.
- "Nenhuma chamada real a registrador, Cloudflare ou e-mail em testes". Every `fetch` in tests is a mock.
- No new dependency. Values live in `config/services.ts`, each with `checkedOn` or `toVerify`.
- Each daily-cron wake sends at most one email. A given alert id is emailed at most once per São Paulo day.

## Review Focus

1. A cron that runs twice the same day must not send the same alert twice. Test: two runs, one send.
2. A failed send must not swallow the alert for the day. Test: the send fails, the claims are released, and the next run sends.
3. A stale or unreadable metric must never raise a service alert. Test: a stale value at 95% gives no item.
4. One failing "Hoje" source in the cron must still email the others. Test: one source throws, and the digest still sends the rest.
5. Without the email settings: no `fetch`, no claim, result `not_configured`. Test it.

---

### Task 1: Config and collectors for Trigger.dev, Resend, Vercel, domains and payments

**Files:**
- Modify: `apps/platform/src/config/services.ts`. `ServiceId` gains `"trigger" | "resend" | "vercel" | "domains" | "asaas"`. `needs` gains `"asaas"`. Add the five services in that order after cloudflare, and source comments.
- Create: `apps/platform/src/lib/server/services/platform.ts`, which exports `jobsCollector(readers)`, `resendCollector(readers)`, `vercelCollector()`, `domainsCollector(readers)` and `paymentsCollector(env)`.
- Modify: `types.ts`. `UsageReaders` gains:
  - `jobsOnDay(day): Promise<{ runs: number; failures: number }>`
  - `alertEmailsOnDay(day): Promise<number>`
  - `domainUsage(day): Promise<{ active: number; monthUsd: number; alerts: number }>`
- Modify: `run.ts`. Add the readers to `supabaseReaders`. `collectorsFromEnv` adds the five collectors. `missingSettings` adds `"asaas"` unless `PAYMENTS_MODE === "asaas"`.
- Test: `apps/platform/src/lib/server/services/platform.test.ts`.

**Metric keys:**
- trigger: `job_runs` and `job_failures` (period day, count).
- resend: `emails_day` (limit 100, toVerify), `emails_month` (limit 3000, toVerify, period month) and `alert_emails_day` (limit 100, day).
- vercel: `function_invocations` and `fast_data_transfer` (toVerify, null limits).
- domains: `managed_active` (now), `registrations_month` (usd, month) and `alerts_open` (now).
- asaas: `payments_received` (count, month, needs asaas).

- [ ] Tests:
  - `jobsCollector` files `job_runs` 7 and `job_failures` 2 as real for the day.
  - `resendCollector` files `alert_emails_day`, and reports `emails_day` and `emails_month` as `to_verify`.
  - `vercelCollector` returns no snapshots and both metrics as `to_verify`.
  - `domainsCollector` files `registrations_month` with `costUsd` equal to the value.
  - `paymentsCollector({})` returns `payments_received` as `not_configured`; with `PAYMENTS_MODE: "stub"` it is still `not_configured`.
  - `collectorsFromEnv` lists 8 collectors.
- [ ] Run them and see them fail. Implement. Run them and see them pass. Fix `services.test.ts` (lib/admin) for the new services count. Commit "Collect usage for jobs, email, Vercel, domains and payments".

### Task 2: Service alerts in "Hoje", sources moved to a server module

**Files:**
- Modify: `apps/platform/src/lib/admin/today.ts`. `TodayKind` gains `"service"`. Add `serviceAlerts(services: ServiceView[]): TodayItem[]`, with:
  - id `service-<service>-<metric>`;
  - title `<Service name>: <label> perto do limite` or `… no limite`;
  - context `usageShare(...)`;
  - href `/admin/servicos`;
  - `since` null;
  - the `ai` service skipped.
- Create: `apps/platform/src/lib/server/today.ts` with `collectToday(db, now?): Promise<TodayAnswer>`. The sources move from the route unchanged, except budget, which reads `ai_spend`. Add a `services` source that reads the latest 30 days of snapshots the way `/api/admin/services` does, through a shared `loadServicesView(db)` exported from `lib/server/services/view.ts`. The services route then uses it too.
- Modify: `app/api/admin/today/route.ts`, which becomes `json(await collectToday(admin.db))`. Modify `app/api/admin/services/route.ts` to use `loadServicesView`.
- Modify: `app/(app)/admin/page.tsx`. `kindLabels.service = "Serviço"`, `linkLabels.service = "Ver serviços"`.
- Test: `today.test.ts`:
  - 85% gives one attention item and 100% one urgent item;
  - a stale value at 95% gives none (Review Focus 3);
  - the ai service is never listed.
- [ ] Failing tests, implement, then the passing run. The existing today route tests still pass. Commit "Show service alerts in Hoje".

### Task 3: One email per alert per day

**Files:**
- Create migration `supabase/migrations/20261208000000_admin_alert_emails.sql`:
  - table `admin_alert_emails(alert_id text check (alert_id ~ '^[a-z0-9_-]{1,120}$'), day date, sent_at timestamptz default now(), primary key (alert_id, day))`;
  - RLS on; revoke all from anon and authenticated; no policy (service role only).
- Add SQL test `supabase/tests/admin_alert_emails.sql`:
  - a second insert of the same key does nothing;
  - anon and a client are refused.
- Create `apps/platform/src/lib/server/alert-email.ts`:
  - `alertDigest(items: TodayItem[]): { subject: string; text: string }`, a pure function. Subject `BrotaSites: N alerta(s) no painel`. Text: one line per item `• title: context`, then the panel link from `hosts.ts`.
  - `sendAlertDigest(deps: { items; day; claim(ids, day): Promise<string[]>; release(ids, day): Promise<void>; env; fetch; log }): Promise<{ sent: number; skipped: "not_configured" | "nothing_new" | null; failed: boolean }>`.
  - `supabaseAlertClaims(db)`.
- Modify `app/api/cron/services/route.ts` and `app/api/cron/keep-alive/route.ts`. After their work they call `collectToday(db)`, then `sendAlertDigest`, and add `alerts` to the answer. Errors are logged by code only.
- Test `alert-email.test.ts`:
  - no settings gives no fetch, no claim and `not_configured` (Review Focus 5);
  - a second run the same day, with nothing new to claim, gives no fetch (Review Focus 1);
  - a 500 answer releases the claims and returns `failed: true`; the next run sends (Review Focus 2);
  - the email body never contains the API key;
  - the request goes to `https://api.resend.com/emails` with a Bearer token and an `Idempotency-Key`.
- Route test: one source throws in `collectToday`, and the digest still sends the others (Review Focus 4).
- [ ] Failing tests, implement, passing run. Apply the migration to Supabase project `unsutwwyewursqvseppc` with `apply_migration` (owner allowed). Commit "Email the team once per alert per day".

### Task 4: Page, e2e, docs

- `servicos` page: the cards are generic. Check the 8 cards on desktop and phone; the "IA no mês" tile is unchanged.
- e2e:
  - `admin-services.spec.ts` gains a domains and payments check: "Sem dados ainda" text for payments.
  - `admin-today` gains a service alert row.
- Docs:
  - `.env.example`: `RESEND_API_KEY=`, `ALERT_EMAIL_TO=`, `ALERT_EMAIL_FROM=`.
  - `scripts/launch/requirements.mjs` and `docs/launch-status.md`: the three, optional, on vercel.
  - `docs/owner-steps.md` PR 4 section: click by click, a Resend API key with "Sending access" restricted to the domain, the three variables in Vercel, and the facts left to verify (Trigger.dev and Vercel limits).
- Screenshots `docs/screenshots/e52-servicos-pr4-{desktop,phone}.png` and `e52-hoje-alerta-desktop.png`.
- [ ] Lint, typecheck, unit, SQL and full e2e pass. Request code review. Open the PR with the "Skills usadas / Não usei" lines. Merge on green.

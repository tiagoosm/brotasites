# E52 PR 1: admin base, "Hoje" and global search (implementation plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (native; the owner's standing rule is to proceed without approvals). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new admin shell (side menu, bottom bar on phones) with one visual pattern, a "Hoje" action queue at `/admin`, the old review queue moved to `/admin/revisao`, and a Ctrl/Cmd+K search over sites, accounts and domains.

**Architecture:** Pure rules in `lib/admin/` (navigation, today's items, search query), tested first with Vitest. Two new route handlers (`/api/admin/today`, `/api/admin/search`) behind `requireAdmin()`. Client components in `components/admin/`. Existing pages keep their code; only the layout and the queue's URL change.

**Tech Stack:** Next.js App Router, Supabase, Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-admin-panel-design.md`

## Global Constraints

- pt-BR copy, plain words; English code and comments.
- Touch targets ≥ 44 px (`min-h-11`); `aria-current="page"` on the current item.
- No secret or raw error text from the server in route answers (use `teamRpcError`, `adminErrors`).
- No invented numbers: a source that fails to read says so; it never shows zero.
- Every route calls `requireAdmin()` first.

## Review Focus

1. One data source failing (e.g. `refund_requests` query error): the other items still render and a line says what could not be read. Test in `today.test.ts`.
2. Search with 1 character, only spaces, or `%`/`,`/`(`: no query is run (or the characters are stripped) and no PostgREST filter breaks. Test in `search.test.ts`.
3. Phone width (375 px): the bottom bar never wraps or scrolls sideways; "Mais" reaches every section. Checked in the browser test.
4. Old links to `/admin` that meant the queue (e.g. the site page's back link): they now point to `/admin/revisao`. Grep for `href="/admin"`.
5. Ctrl+K while typing in a text field of a page: still opens search (it is the team's shortcut), Esc closes and returns focus to the trigger.

---

### Task 1: Navigation model

**Files:** Create `apps/platform/src/lib/admin/nav.ts`, test `nav.test.ts`.

**Produces:** `adminSections: AdminSection[]` (`{ id, label, href, pages: {href,label}[] }`) in the spec's order (Qualidade left out until PR 5); `sectionOf(path: string): AdminSection | undefined` (longest-prefix match; `/admin/sites/<id>` and `/admin/revisao` → Sites; `/admin` exactly → Hoje); `MOBILE_PRIMARY = ["hoje","sites","servicos","dominios"]`.

- [ ] Test: `sectionOf("/admin")?.id === "hoje"`, `sectionOf("/admin/sites/abc")?.id === "sites"`, `sectionOf("/admin/revisao")?.id === "sites"`, `sectionOf("/admin/limites")?.id === "servicos"`, `sectionOf("/admin/visao-geral")?.id === "funil"`, `sectionOf("/admin/contas/x")?.id === "clientes"`; labels in order equal `["Hoje","Sites","Serviços","Clientes e receita","Funil","Domínios","Sistema"]`.
- [ ] Run, fail; implement; run, pass; commit.

### Task 2: Today's rules

**Files:** Create `apps/platform/src/lib/admin/today.ts`, test `today.test.ts`.

**Produces:** `TodayKind = "refund"|"failed"|"stuck_jobs"|"budget"|"domain"|"deletion"|"payment"|"review"`; `TodayItem { kind; id; title; context; since: string|null; severity: "urgent"|"attention"|"routine"; href; action?: {kind:"retry_site"|"domain_retry"|"domain_resolve"; id} }`; `sortToday(items): TodayItem[]` (severity, then oldest `since` first, nulls last); `severityOf(kind)`: refund, failed, stuck_jobs, budget(over) → urgent; domain, deletion, payment, budget(alert) → attention; review → routine; `refundContext(amountCents, requestedAt, now)` → `"R$ 297,00 · pedido há 2 dias"`, "hoje" when < 1 day; `waitingFor(since, now)` → "há 5 min" / "há 3 h" / "há 2 dias".

- [ ] Tests for sort order, the three time formats, refund context.
- [ ] Run, fail; implement; pass; commit.

### Task 3: `/api/admin/today`

**Files:** Create `apps/platform/src/app/api/admin/today/route.ts`; move the domain alert texts to `apps/platform/src/lib/admin/domain-alerts.ts` (`domainAlertText(alert)`) and use it in `dominios/page.tsx`.

Answer: `{ items: TodayItem[], unreadable: string[] }`. Each source in its own `try`, label pushed to `unreadable` on error ("pedidos de desistência", …). Sources per the spec's "Hoje" list; `failed` uses `failuresBySite` for the context line; budget reads `admin_overview` `today.spentUsd` with `budgetLevel`; stuck jobs reuse `STUCK_JOB_MINUTES` / `runningCutoff()`. Payment failures: last 30 days.

- [ ] Typecheck; commit.

### Task 4: Search

**Files:** Create `apps/platform/src/lib/admin/search.ts` (`searchTerm(q): string|null`, lowercase, strips anything outside `[a-z0-9@._ -]`, trims, null under 2 chars), test `search.test.ts`; route `apps/platform/src/app/api/admin/search/route.ts` (sites by subdomain and draft business name `ilike`, accounts through `admin_accounts` with `p_query`, domains from `domain_orders.domain` and `site_domains.host`; 8 per group); `components/admin/search-dialog.tsx` (native `<dialog>`, listbox with arrow keys, Enter opens, Esc closes, Ctrl/Cmd+K toggles).

- [ ] Tests: `searchTerm("a") === null`, `searchTerm("  ") === null`, `searchTerm("Padaria%,(") === "padaria"`, `searchTerm("ze@x.com") === "ze@x.com"`.
- [ ] Run, fail; implement; pass; commit.

### Task 5: Shell, visual pattern and pages

**Files:** Create `components/admin/ui.tsx` (`AdminPage`, `SubTabs`, `Card`, `EmptyState`, `ErrorState`), `components/admin/shell.tsx` (side menu ≥ lg, bottom bar < lg with "Mais" sheet, search button); modify `app/(app)/admin/layout.tsx` to use the shell; move `app/(app)/admin/page.tsx` to `app/(app)/admin/revisao/page.tsx`; new `app/(app)/admin/page.tsx` ("Hoje"); `SubTabs` on Sites (Publicados / Revisão) and Serviços (Custos / Limites); fix links to the queue.

- [ ] Lint, typecheck, tests, build; commit.

### Task 6: Browser check and docs

- [ ] Playwright against `next dev` with the admin check mocked is not possible without a session: run the shell pages in a dev build with a test admin if available; otherwise screenshot desktop/mobile through a local harness page and say so in the PR. Console clean; time to first content.
- [ ] Update `docs/launch-status.md` and `docs/owner-steps.md` (nothing for the owner in PR 1: say so).
- [ ] Code review, PR with "Skills usadas" / "Não usei".

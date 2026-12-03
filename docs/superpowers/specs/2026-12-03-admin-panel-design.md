# E52: the team panel, redesigned (design)

Replaces E48 (never built). Owner's brief: `E52` in the conversation of 2026-12-03. Owner's standing rule: proceed without asking for approval; merge each PR when CI is green.

## Intent

A panel that answers in 10 seconds: what needs me today, how much am I spending and how close to the limits, which sites are on the air, which are being produced and where they are stuck. Clear, fast, readable on a phone. Operate mode: scanning beats decoration.

## Goals, non-goals, anti-goals

- Goals: one action queue ("Hoje"); one navigation and one visual pattern for every admin page; sites on the air and in production; costs and limits of every service; quality and funnel numbers; system health, audit log and an emergency pause.
- Non-goals: real payment data (Asaas is a stub: "Sem dados ainda"); analytics on client sites (product rule: none); a new design system.
- Anti-goals: an invented number (every number is real, estimated and labelled, or "Sem dados ainda"); a secret reaching the browser, a log or a route answer; an action the team cannot undo without a confirmation.

## Constraints (from the repository)

- Next.js App Router, client pages reading `/api/admin/*` route handlers that call `requireAdmin()` on every request (`lib/server/admin.ts`). The layout checks `is_admin` and the second step (E33).
- Existing pages keep their URLs and features: queue (`/admin`), sites (`/admin/sites`, `/admin/sites/[id]`), catalog, overview (`visao-geral`), costs (`custos`), accounts (`contas`), domains (`dominios`), limits (`limites`).
- Data that exists: `sites` (status), `jobs` (failures, stuck), `refund_requests` (`requested`), `domain_orders` (`alert`), `ai_spend` and the AI budget (`lib/admin/budget.ts`), `payments` (`failed`), `site_takedowns` and scheduled deletions (`deletion_error`). There is **no table of abuse reports**: reports reach the team by email (docs/abuse-and-content.md), so "Hoje" lists takedown problems (failed deletions) and suspended sites, not reports.
- pt-BR copy, the platform's tokens (`docs/platform-design.md`), touch targets of 44 px, `docs/ux-laws.md` checklist.

## Approaches considered

1. **A shell with a side menu (desktop) and a bottom bar (phone), sections with their own sub-tabs, existing pages moved under the sections** (chosen). Keeps every page and URL, adds the queue and the search on top, and lets PRs 2 to 6 replace one section at a time.
2. One long dashboard page with every block. Fast to build, but it fails the 10-second test once services and sites are added, and is heavy on a phone.
3. Rebuild every page in PR 1. Too big for one review; every later PR would rewrite it again.

## The design (PR 1 in full; PRs 2 to 6 in outline)

### Navigation (PR 1)

Order from the brief. A section appears only once it has a page: an item that leads nowhere is worse than a missing one.

| Section | PR 1 pages (sub-tabs) | Later |
|---|---|---|
| Hoje | `/admin` (new action queue) | alerts from services (PR 4) |
| Sites | `/admin/sites` (publicados), `/admin/revisao` (the old queue, moved from `/admin`) | PR 2: No ar, Em produção, Precisam de atenção |
| Serviços | `/admin/custos`, `/admin/limites` | PR 3–4: `/admin/servicos` |
| Clientes e receita | `/admin/contas` | PR 5 |
| Qualidade | — (added in PR 5) | PR 5 |
| Funil | `/admin/visao-geral` (it holds the funnel and the period's numbers) | PR 5 |
| Domínios | `/admin/dominios` | PR 6 polish |
| Sistema | `/admin/catalogo` | PR 6: health, audit log, pause |

- Desktop (≥ 1024 px): a left column with the sections; the current one marked (`aria-current`). Phone: a bottom bar with Hoje, Sites, Serviços, Domínios and "Mais" (a sheet with the rest), so it never wraps or scrolls sideways.
- Sub-tabs under the page title when a section has more than one page.
- `/admin/sites/[id]` stays where it is, under "Sites".

### Visual pattern (PR 1)

`components/admin/ui.tsx`: `AdminPage` (title, one-line description, optional actions), `SubTabs`, `Card`, `EmptyState` ("Nada pendente" style: a sentence and, when useful, a next step), `ErrorState` (what failed and "Tentar de novo"), loading uses the existing `Loading`. Numbers use `Stat` (kept). Later PRs reuse these; no page invents its own card.

### Hoje (PR 1)

`GET /api/admin/today` returns items, each `{ kind, id, title, context, since, severity, action }`, ordered by severity then age:

- `review`: sites `in_review` (oldest first): name, category, city, reviewer's verdict, waiting time. Action: "Revisar" (opens the site page).
- `failed`: sites `needs_attention` with the newest failed step in a line. Action: "Tentar de novo" (the existing retry route, with a confirmation).
- `stuck_jobs`: jobs queued or running past the existing limits (`STUCK_JOB_MINUTES`, `runningCutoff`): one item with the count. Action: "Ver visão geral".
- `refund`: `refund_requests` still `requested`: amount and days since the request (the 7-day rule makes this urgent). Action: "Registrar reembolso" (site page, where the note is written).
- `domain`: `domain_orders` with an `alert`: domain, alert in plain words. Actions: "Tentar de novo" and "Marcar como resolvido" (the existing domains route).
- `deletion`: scheduled deletions with `deletion_error`. Action: "Abrir site".
- `payment`: `payments` with `status = failed` in the last 30 days. Action: "Abrir site".
- `budget`: today's AI spend past the alert ratio (`budgetLevel`). Action: "Ver custos".

Empty: "Nada pendente. Tudo em dia por aqui." Each kind is collected on its own; one failing source shows a line saying what could not be read, and the rest still shows.

Rules in `lib/admin/today.ts` (pure, tested first): severity, ordering, the plain-words context of each kind.

### Global search (PR 1)

Ctrl/Cmd+K (and a search button in the shell) opens and closes a dialog. `POST /api/admin/search` with `{ q }` (team only; POST so an e-mail never lands in an address or an access log, at least 2 characters, at most 8 results per group): sites by name or address, accounts by email (through the existing `admin_accounts` RPC), domains by name (`domain_orders` and `site_domains`). Arrow keys and Enter, Esc closes. A group that fails to read is named ("Não deu para ler"), never shown as "Nada encontrado".

### PRs 2 to 6 (outline; each gets its own plan)

- PR 2 Sites: three tabs, stuck thresholds in `config/admin.ts`, row actions.
- PR 3 Services base: `service_usage_snapshots` (RLS team only), `ServiceCollector`, daily Trigger.dev task, Cloudflare (billable usage, read-only token), AI, Supabase collectors, page and summary.
- PR 4 Services rest and alerts: Trigger.dev, Resend, Vercel, domains, Asaas stub; alerts in "Hoje" and one email per alert per day. Note: product rule says emails only when someone must act; a team alert is exactly that.
- PR 5 Revenue and profit (owner's addition of 2026-12-03), Clients, Quality, Funnel:
  - Revenue: gross (paid `payments`), refunds, net; profit = net revenue minus every service's cost for the same period (AI from `ai_spend`, the rest from `service_usage_snapshots`, PR 3–4), and the margin per published site. Values in R$ with USD alongside where the cost is in dollars.
  - Period switch on top: day / week / month, the same for every chart of the section. Charts where they help: revenue, costs and profit; sites published; the funnel's steps; AI cost; each service's use against its limit; review time and generation failures.
  - No invented numbers: stub payments are tests, never revenue. Until a real provider (Asaas) is on, revenue reads "Sem dados ainda" and profit is not computed (costs still show).
  - `dataviz` skill before any chart; one chart pattern for the whole panel (Serviços in PR 3 uses the same).
- PR 6 System: health, audit table written by every admin action, generation pause, CSV export, polish and accessibility review.

## Left to the builder

Exact spacing and type within the platform's tokens; the copy of each line (plain pt-BR, `docs/platform-copy.md`); how the bottom bar's "Mais" sheet animates (none needed).

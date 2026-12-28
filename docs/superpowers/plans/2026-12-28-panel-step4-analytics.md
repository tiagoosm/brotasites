# Panel step 4 (Análises) Implementation Plan

**Goal:** a page that shows visits, the funnel, the business and the client sites' visits, by day, week and month.

**Architecture:** the platform counts its own pages through one small component of ours and a route that writes daily totals to Postgres. The Worker counts client sites on the server into Workers Analytics Engine; the panel copies the daily totals to Postgres, because the engine keeps three months. Accounts, funnel and business come from tables that already exist, so they show history.

**Spec:** the owner's request of 2026-12-28, section 5.

## Options compared (official docs, 2026-12-28)

| Option | Limits and price | Verdict |
|---|---|---|
| Our own counter | No extra service; a few rows a day in the database we have | Chosen for the platform |
| Workers Analytics Engine | Free plan: 100,000 points and 10,000 queries a day; kept 3 months; not billed yet | Chosen for client sites: written on the server, nothing in the page |
| Vercel Web Analytics | A script of Vercel's in the page, counted per event; does not cover client sites, which are on Cloudflare (allowance to verify) | Rejected: "sem script de terceiros" |

## Global constraints

- "Sem cookies, sem script de terceiros, sem guardar IP, sem dado pessoal." No route, database row or log receives an IP address or a user agent.
- Unique visitors by a daily code: SHA-256 of a random secret of the day, the address and the browser. The secret and the codes are deleted when the day ends.
- Bots, the team's visits and prefetches are not counted. Counts start when installed, and the page says the date.

## Review focus

- A period that starts before the counting: the funnel leaves the visits out and says why, never a false loss.
- A forged or strange address, `utm_source` or referrer: only known pages and short plain labels are stored; at most 200 labels a day.
- A repeated request: at most 500 views per visitor and 3,000 per address a day.
- Analytics Engine unreachable or not configured: the last saved numbers stay, and the page says it could not update.
- The Worker's counter failing: the site is served all the same.

## Tasks

- [ ] 1. `20270101000000_analytics.sql` + `supabase/tests/analytics.sql`: `visit_daily`, `visit_seen`, `visit_salts`, `site_visits_daily`; `server_visit_salt()`, `server_count_visit(...)`, `server_save_site_visits(jsonb)`, `admin_analytics(date)`.
- [ ] 2. `lib/visits.ts` (`pageOf`, `sourceOf`, `campaignOf`, `deviceOf`, `isBot`), `lib/server/visits.ts` (`visitorCode`, `countVisit`), `POST /api/visita`, `components/visit-counter.tsx`.
- [ ] 3. Worker: `src/visits.ts` (`visitOf`), the `VISITS` dataset; `lib/server/site-visits.ts` (`readSiteVisits`, `syncSiteVisits`), in the daily routine and when the panel opens.
- [ ] 4. `lib/admin/analytics.ts` (`analyticsOf`), `GET /api/admin/analytics`, `/admin/analises`; the menu's "Funil" becomes "Análises".
- [ ] 5. Privacy Policy, `CLAUDE.md`, `docs/legal-compliance.md`, `docs/security.md`, `docs/hosting.md`, `docs/owner-steps.md`.

# E67: admin accounts without limits, publishing by courtesy

> **For agentic workers:** execute inline, test first (superpowers:executing-plans, superpowers:test-driven-development).

**Goal:** the accounts in `public.admins` generate, redo, edit and publish their own sites without limits and without paying; nothing changes for everyone else.

**Architecture:** one rule in the database, `private.is_team_account(user)`, asked with the site's owner. A courtesy is a row in `site_courtesies`, outside `payments`. `private.site_released(site)` (paid or courtesy) serves the technical checks; `private.site_paid` stays real money only.

**Spec:** the owner's prompt of 2026-12-30 and the answers: no payment screen and no plan for an admin; a former admin is out of scope for now; the copy opens at once.

## Constraints

- Never an e-mail in the code, never a browser value, never only a hidden button. A read that fails means the normal limits.
- An admin acting on a client's site does not free the client.
- No courtesy in revenue, profit, funnel ("paid", "live"), Stripe reconciliation or AI balance; no refund, withdrawal, renewal or own domain.
- The hourly route limits, content locks, quality gates, pause, CAPTCHA, email confirmation and sign-in limits stay for everyone.
- Migration `20270102000000_team_courtesy.sql` first, then the code. Not applied to production without the owner's OK.

## Review focus

1. Two clicks on "Publicar": one courtesy, one publish job.
2. A client calling the approve route: still a payment, never a courtesy.
3. A password-reset session of an admin: refused.
4. An admin's site with a real payment: republished as paid, no courtesy row.
5. Code running before the migration: normal limits, nobody blocked.

## Tasks

1. **Database** (`supabase/tests/team_courtesy.sql` first). `is_team_account`, `site_courtesies` + RLS (owner reads), `site_released`; `server_publish_courtesy(p_site_id, p_user_id) -> {jobId}`; limits lifted in `allowed_open_sites`, `start_directions`, `directions_quota` (`unlimited`), `request_rebuild`, `server_request_category`, `idle_candidate`, `ai_account_balance` (`unlimited`); `server_approve` republishes a courtesy; `site_stage` stops a courtesy at 4.
2. **AI and jobs.** `AccountBalance.unlimited` skips the 20/40 rounds in `SpendingGuard.admit`; `hasPaidPublish` becomes true for a courtesy.
3. **Routes.** `lib/server/team.ts`: `isTeamAccount(db, userId)`; approve (courtesy), retry and admin site page (by the site's owner), export (at once).
4. **Screens.** "Publicar (cortesia da equipe)", no payment words, no plan, no countdown, no deletion date; the payment address sends an admin back to the site.
5. **Panel.** "Cortesia" in Sites > "Todos" and on the site's page; audit action `site_courtesy`.
6. **Docs, full checks, browser run, review, PR without merge.**

# E56 PR 8: AI panel, docs and closing measurements — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One admin page "IA e gosto" with visual scores, review incidents, variety, learned weights and evaluator runs; a per-site cost target on Custos; criteria on a site's page; E56 docs brought up to date; closing measurements reported.

**Architecture:** A read-only route `GET /api/admin/ai-quality?days=7|30|90` (requireAdmin, service role) fetches rows and hands them to pure helpers in `lib/admin/ai-quality.ts`, which reuse `varietyReport`. The page is a client component like the other admin pages, using `adminGet`, `BarChart` and the existing period switch.

**Tech Stack:** Next.js App Router, Supabase service role, Vitest, Playwright + fake Supabase, axe.

**Spec:** `docs/superpowers/specs/2026-12-11-e56-pr8-panel-docs-design.md`

## Global Constraints

- Admin only; nothing written; no migration.
- Never send a report's `config`, findings' messages with client text, or prompts to the browser: only numbers, check names, site ids/subdomains and dates.
- pt-BR copy; one-hue charts (E52 `BarChart`); 44 px targets; axe clean.
- Row caps: 2000 reports, 3000 directions per read; `capped: true` when hit.
- Cost target band US$ 0.70–0.90 in `config/limits.ts` as `ai.targetPerSiteUsd: { min: 0.7, max: 0.9 }`.

## Review Focus

- An empty period (no reports, no directions, no weights, no eval runs): every section shows its empty text, no NaN. → test in Task 1 (`summarizeAiQuality` with empty input) and Task 3 e2e.
- Reports from before PR 7 (no `criteria`): left out of the means, counted in "revisões lidas". → Task 1 test.
- A `days` value outside 7/30/90: the route falls back to 30. → Task 2 test.
- A `needsAttention` report with no blocking finding (an invalid config, a build error): grouped under "outro". → Task 1 test.
- `ai_eval_runs.report` missing `recommendation` (an old or partial record): shown with "—". → Task 1 test.

---

### Task 1: Pure helpers

**Files:** Create `apps/platform/src/lib/admin/ai-quality.ts`, test `apps/platform/src/lib/admin/ai-quality.test.ts`.

**Interfaces — Produces:**
- `interface QualityInput { reports: { siteId: string; subdomain: string | null; createdAt: string; status: string; report: Record<string, unknown> }[]; directions: { family: string; siteId: string; direction: string; identity: unknown; features: unknown }[]; learned: { kind: string; ref: string; weight: number | string; suggested: number; chosen: number; redone: number; approved: number; updated_at: string }[]; evalRuns: { created_at: string; spent_usd: number | string; stopped: boolean; report: Record<string, unknown> }[]; capped: boolean }`
- `summarizeAiQuality(input: QualityInput): AiQuality` with `AiQuality = { reviews: number; scored: number; criteria: Record<Criterion, number> | null; meanScore: number | null; belowBar: number; escalated: number; weekly: { key: string; label: string; value: number | null }[]; lowest: { siteId; subdomain; score; createdAt }[] (10); incidents: { byCheck: { check: string; count: number }[]; latest: { siteId; subdomain; createdAt; check: string }[] (10) }; variety: { directions; heroes; compositions; fontPairs; palettes; structures; arrangements; pieces; heroShare: number | null }; learned: { up: LearnedRowView[]; down: LearnedRowView[]; updatedAt: string | null }; evalRuns: { createdAt; spentUsd; capUsd: number | null; stopped; recommendation: Record<string, string> }[]; capped: boolean }`.

- [ ] Tests: `summarizeAiQuality` on (a) empty input → `criteria: null`, `meanScore: null`, empty lists, `heroShare: null`; (b) two PR 7 reports and one old report → `reviews: 3`, `scored: 2`, means rounded, `belowBar`/`escalated` counted from the flags; (c) a `needsAttention` report whose first `blocking` finding has `check: "overflow"` and one with none → `byCheck` `[{overflow,1},{outro,1}]`; (d) learned rows → `up` sorted by weight desc (only weight > 1), `down` asc (only < 1), `weight` as number; (e) eval run without `recommendation` → `{}`.
- [ ] Run: `cd apps/platform && npx vitest run src/lib/admin/ai-quality.test.ts` → FAIL (module missing).
- [ ] Implement. Variety: map directions per site to `varietyReport([{family, directions:[{id: direction, identity, features}]}])`; `heroShare = distinct.heroes / directions`. Weekly key = ISO date of the Monday (UTC), label `dd/mm`.
- [ ] Run tests → PASS. Commit "Summarize the AI quality numbers for the team panel".

### Task 2: Route

**Files:** Create `apps/platform/src/app/api/admin/ai-quality/route.ts` and `route.test.ts`.

- [ ] Tests (same mocking style as `app/api/admin/catalog/pieces/route.test.ts` if present, else `costs`): non-admin → 401/403 from `requireAdmin`; `?days=12` reads with 30; response has no `config` key anywhere (`JSON.stringify(body)` does not contain `"config"`).
- [ ] Implement `GET`: `requireAdmin(request)`; since = now − days; queries: `review_reports` (`site_id, status, report, created_at`, joined `sites(subdomain)`, `created_at >= since`, order desc, limit 2000); `site_directions` (`site_id, direction, identity, features, sites(family?)` — family from `sites.config->business->family` is not a column: read `identity`'s family if present, else `"outro"`); `catalog_learned_weights` (all, kind variant); `ai_eval_runs` (latest 10). Strip `report` to the keys the helper reads (`agentScore, criteria, escalated, belowBar, findings[].check/blocking`) before passing on. Return `summarizeAiQuality(...)`.
- [ ] Run tests → PASS. Commit "Serve the AI quality numbers to the team panel".

### Task 3: Page, navigation, costs target, site criteria

**Files:** Create `apps/platform/src/app/(app)/admin/qualidade/ia/page.tsx`; modify `lib/admin/nav.ts` (+ `nav.test.ts`), `config/limits.ts`, `app/(app)/admin/custos/page.tsx` (+ helper in `lib/admin/ai-costs.ts` with test), `app/(app)/admin/sites/[id]/page.tsx`; e2e `apps/platform/e2e/admin-ai-quality.spec.ts` with fake Supabase fixtures.

- [ ] nav test: Qualidade section pages are `[{/admin/qualidade, "Qualidade"}, {/admin/qualidade/ia, "IA e gosto"}]` → fail → add → pass.
- [ ] `costTarget(meanUsd: number | null): "below" | "within" | "above" | null` in `ai-costs.ts` with tests (0.5 below, 0.8 within, 1.0 above, null null); show on Custos next to the per-site figure: "Meta: US$ 0,70 a 0,90 por site".
- [ ] Page sections in the spec's order; period switch 7/30/90 (reuse `PeriodSwitch` if its API fits, else three buttons); empty texts: "Nenhuma revisão com notas neste período.", "Nenhum incidente neste período.", "Nenhuma direção neste período.", "Os pesos ainda não foram calculados.", "Nenhuma avaliação ainda. Ela é rodada pelo dono no Trigger.dev." Link "Peças geradas" → `/admin/catalogo#pecas` (add the id there).
- [ ] Site page: when the last report has `criteria`, a row "Notas do crítico" with the five numbers and "foi ao revisor final" when `escalated`.
- [ ] e2e: admin opens /admin/qualidade/ia at 1280 and 390 px, sees the five headings and a lowest-site link, axe has no violations; empty fixture shows the empty texts. Screenshots saved for the PR.
- [ ] Run unit + e2e → PASS. Commit "Add the IA e gosto page, the cost target and the critic's notes".

### Task 4: Docs and closing measurements

- [ ] Check each doc against the code and update: `categories.md`, `ai-and-reviewer.md` (panel), `hosting.md` (multipage), `product.md`, `launch-status.md`, `legal-compliance.md`, `owner-steps.md` (evaluator still pending, the new page), `CLAUDE.md`, `.env.example` (every variable read in `apps/jobs/src/env.ts`, `packages/ai/src/config.ts`, platform env, compared by script).
- [ ] Rerun `pnpm --filter @brotasites/jobs contact-sheet` and `pnpm --filter @brotasites/ai eval:variety` (simulated); save as `docs/ai-evals/baseline-2026-12-11/` and `variety-2026-12-11.md`; write the comparison with 2026-12-10 in `docs/ai-evals/README.md`.
- [ ] Cost report: production `ai_calls` per site and task (read-only SQL) and the estimate for the new pipeline, in `docs/ai-evals/cost-2026-12-11.md`.
- [ ] Commit "Bring the E56 docs up to date and record the closing measurements".

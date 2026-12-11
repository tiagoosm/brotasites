# E56 PR 7: Visual critic and taste regression Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two-pass critic with per-criterion scores over every page, a CI taste regression, and learned catalog weights from client behavior.

**Architecture:** The reviewer's browser checks photograph and measure every page; a `TwoPassCritic` (reviewer package) replaces the single agent; the jobs meter each pass, run a taste-regression CLI in CI, and recompute learned weights daily into a new table the engine reads.

**Tech Stack:** TypeScript, zod v4, Playwright, Vitest, Supabase (SQL migration + RLS tests), Trigger.dev schedules, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-10-e56-pr7-visual-critic-design.md`

## Global Constraints

- No real AI, Cloudflare, Stripe or email call in tests or CI (simulated mode).
- Client text always delimited (`delimit`), model output validated by zod; no URL or script from the model.
- Critic opinion never holds a site; security never depends on it.
- `AGENT_SCORE_THRESHOLD = 60`, `CRITERION_FLOOR = 40`, doubt band ±10, `MAX_BROWSER_PAGES = 8`, screenshot widths 360 and 1280.
- Learned weight: 1 until `suggested ≥ 5`; `clamp(3 × (chosen + approved + 2) / (suggested + redone/2 + 6), 0.5, 2)`; admin retired = 0, recommended = 3 win.
- Regression gate: global mean −2, business mean −8, variety < 95% of baseline.
- English in code and docs; pt-BR in finding messages.

## Review Focus

- A site with a single page (1.2 config): the critic runs one first-pass call and the home-counted-twice mean still works.
- A first-pass answer that is invalid for one page of several: the site escalates and the other pages' scores still count.
- Learned weights for a variant the catalog no longer has: ignored, never crash the draw.
- A business added to the regression set without a baseline entry: reported as new, not a failure.
- A page whose screenshot is taller than 7000 px: photographed viewport-only (existing rule) and metrics still read.

---

### Task 1: Per-page screenshots and page metrics

**Files:** Modify `packages/reviewer/src/browser-checks.ts`; Test `packages/reviewer/test/e2e/*` (existing browser e2e) and a new `packages/reviewer/test/metrics.test.ts` for pure helpers.

**Interfaces — Produces:**
- `Screenshot { width: number; path: string; png: Buffer }`
- `PageMetrics { path: string; width: number; h1Px: number; bodyPx: number; maxLineChars: number; sectionHeights: number[]; images: { real: number; total: number }; ctaAboveFold: boolean }`
- `BrowserResult { findings; screenshots; metrics: PageMetrics[] }`

- [ ] Write a browser e2e test: a built two-page site yields screenshots for `/` and the inner page at 360 and 1280 (4 shots) and 4 metrics rows with `h1Px > bodyPx > 0`.
- [ ] Run it; expect FAIL (only the home is photographed, no metrics).
- [ ] Implement: photograph every page at `screenshotWidths`; one `page.evaluate` collects the metrics (call to action = first `a.btn, a[data-cta], header a[href^="https://wa.me"]`-like element the templates mark; read the templates to pick the real selector).
- [ ] Run reviewer unit + e2e; PASS. Commit "Photograph and measure every page in the browser checks".

### Task 2: Criteria, simulated critic and two-pass critic

**Files:** Create `packages/reviewer/src/critic.ts`; Modify `agent.ts` (AgentInput/AgentResult, `reviewerAgentFromEnv`), `index.ts`; Test `packages/reviewer/test/critic.test.ts`.

**Interfaces — Produces:**
- `criticCriteria`, `type Criteria = Record<Criterion, number>`, `overallOf(c): number`, `CRITERION_FLOOR = 40`, `DOUBT_BAND = 10`
- `criticAnswerSchema` (`{ criteria, findings }`), `CRITIC_FIRST_PROMPT_VERSION`, `CRITIC_FINAL_PROMPT_VERSION`, `SIMULATED_CRITIC_VERSION`
- `AgentInput` adds `pages: { path: string; html: string }[]`, `metrics: PageMetrics[]`, `risk: RiskLevel`
- `AgentResult` adds `criteria?: Criteria`, `escalated?: boolean`, `calls: { task: "critic_first" | "critic_final"; model: string; usage: Usage; costUsd: number }[]` (removes `call`)
- `SimulatedCritic`, `TwoPassCritic(first: ModelClient, final: ModelClient)`, `isDoubtful(criteria, findings, risk, failed): boolean`

- [ ] Tests (fake `ModelClient` returning canned JSON):
  - `overallOf` is the rounded mean;
  - first pass makes one `critic_first` call per page; home counted twice in the site mean;
  - overall 75, no high note, low risk → no final call, `escalated` false;
  - overall 65 (in band) → one `critic_final` call with ≤ 6 images, its criteria replace the first's;
  - risk `high` → escalates even at 95; a criterion 35 → escalates;
  - one page's first answer invalid → escalates, other pages still averaged;
  - final call throws `ModelError` → first-pass result kept plus `agent:unavailable`;
  - client text reaches the prompt only inside the `delimit` block;
  - simulated critic: h1/body ratio 1.3 scores hierarchy ≤ 45, ratio 2.4 scores 100; body 14 px at 360 lowers legibility; repeated titles lower rhythm; deterministic for the same input.
- [ ] Run; FAIL. Implement. Run; PASS. Commit "Add the two-pass visual critic with criteria".

### Task 3: Review loop, cascade and pipeline metering

**Files:** Modify `packages/reviewer/src/review.ts`, `apps/jobs/src/pipeline.ts`, `apps/jobs/src/cascade.ts` (types only if needed); Tests `packages/reviewer/test/review.test.ts`, `apps/jobs/test/pipeline.test.ts`.

**Interfaces — Consumes:** Task 1 `BrowserResult.metrics`, Task 2 `AgentResult`. **Produces:** `ReviewReport.criteria?`, `ReviewReport.escalated?`; `belowBar` true when any criterion < `CRITERION_FLOOR`.

- [ ] Tests: a criterion of 30 with overall 70 makes `belowBar` true; the agent receives every page and the metrics; the pipeline logs one `ai_calls` row per entry in `calls` with its own task (`critic_first` ×N, `critic_final` ×1); the saved report has `criteria` and `escalated`.
- [ ] FAIL → implement (risk from `riskOf(config.business.category)`) → PASS. Commit "Feed the critic's criteria to the bar and meter each pass".

### Task 4: Learned weights (engine, migration, routine)

**Files:** Modify `packages/engine/src/weights.ts`, `directions.ts`; Create `supabase/migrations/20261220000000_catalog_learned_weights.sql`, `supabase/tests/catalog_learned_weights.sql`, `apps/jobs/src/catalog-learning.ts`, `apps/jobs/src/trigger/catalog-learning.ts`; Modify `apps/jobs/src/store.ts`, `memory-store.ts`, `supabase-store.ts`; Tests `packages/engine/test/weights.test.ts`, `apps/jobs/test/catalog-learning.test.ts`.

**Interfaces — Produces:**
- `CatalogWeights.learned?: Record<string, number>` (variant id → weight); `variantWeight` = admin state, else learned, else 1.
- `learnedWeight(s: { suggested; chosen; redone; approved }): number`
- `signalsFrom(rows: { directions: { id; site_id; round; identity; composition_key }[]; sites: { id; approved_direction; approved_at; round }[] }): { kind: "variant" | "composition"; ref: string; suggested; chosen; redone; approved }[]`
- `PipelineStore.learnedWeights(): Promise<Record<string, number>>` and `saveLearnedWeights(rows)`; `catalogWeights()` includes `learned`.
- Table `catalog_learned_weights (kind text check in ('variant','composition'), ref text 1..80, weight numeric check between 0.5 and 2, suggested/chosen/redone/approved integer ≥ 0, updated_at, primary key (kind, ref))`, RLS on, revoke from anon and authenticated.
- Schedule `catalog-learning`, cron `27 6 * * *` (UTC, off-peak Brazil night).

- [ ] Tests: `learnedWeight` with suggested 4 → 1; 10 suggested, 8 chosen, 4 approved → 2 (cap); 20 suggested, 0 chosen, 10 redone → 0.5 (floor); retired admin state beats learned 2 → 0; recommended beats learned 0.5 → 3; a learned id not in the catalog is ignored by the draw; `signalsFrom` counts a direction in round 0 of a site at round 2 as redone, and the approved direction as chosen (+approved when `approved_at`); RLS test: anon and authenticated cannot select or insert.
- [ ] FAIL → implement → PASS (engine, jobs, `bash supabase/tests/local/run.sh`). Commit "Learn variant weights from the clients' choices".

### Task 5: Taste regression CLI and CI job

**Files:** Create `packages/ai/src/evals/niches.ts` (7 fictional businesses, one per family: health, automotive, home-services, retail, education, professionals, pet-agro-institutions; exported from `@brotasites/ai/evals`), `apps/jobs/src/taste/regression.ts` (pure: report + gate), `apps/jobs/src/taste/cli.ts`, `docs/ai-evals/taste-baseline.json`; Modify `apps/jobs/package.json` (script `taste-regression`), `.github/workflows/ci.yml` (job "Taste regression"); Tests `apps/jobs/test/taste.test.ts`.

**Interfaces — Produces:**
- `catalogFingerprint(): string` (16 hex; in `packages/catalog`)
- `TasteReport { versions: { artDirector; criticFirst; criticFinal; simulatedCritic; catalog }; businesses: { slug; scores: number[]; mean }[]; criteria: Criteria; variety: Record<string, number> }`
- `compareTaste(baseline: TasteReport, current: TasteReport): { failures: string[]; notes: string[] }`

- [ ] Tests: global mean −3 fails; business −9 fails, −7 passes; variety at 94% fails; a business absent from the baseline is a note, not a failure; markdown report lists versions.
- [ ] FAIL → implement → PASS. Run the CLI locally (`PW_CHROMIUM=/opt/pw-browsers/chromium pnpm --filter @brotasites/jobs taste-regression --update`), commit the baseline, run again without `--update` → exit 0.
- [ ] Add the CI job (checkout, pnpm, build, Playwright Chromium, run, upload `taste-report` artifact). Commit "Run the taste regression in CI".

### Task 6: Docs, cost and verification

**Files:** `docs/ai-and-reviewer.md` (critic section), `docs/catalog-promotion.md` (learned weights), `docs/ai-evals/README.md` (taste regression), `.env.example` (no new variables; confirm `AI_MODEL_CRITIC_FIRST`/`FINAL` described).

- [ ] Write the cost estimate per site from `prices.ts` (first pass Haiku × pages, final Opus when doubtful) vs target 0.7–0.9.
- [ ] Full check: `pnpm -s lint && pnpm -s turbo run typecheck test build --continue --concurrency=2 && pnpm -s test:scripts`, e2e (non-platform), RLS run.
- [ ] Independent code review (requesting-code-review), fix, PR in pt-BR, CI green, merge, apply migration in production.

# E56 PR 7: visual critic and taste regression (design)

Brief: E56, "PR 7 — Crítico visual e regressão de gosto". The owner's standing rule is to proceed without questions; every call below that the brief does not make is marked **decisão minha**.

## Intent

Today one reviewer agent (on the `critic_final` model) looks at two screenshots of the home page only and gives one overall score. Sites have several pages since PR 5, the art director has more freedom since PR 6, and nobody looks at the inner pages or tracks whether taste gets worse when a prompt or the catalog changes. This PR:

1. splits the critic into a cheap first pass over every page and width and a strong final pass only where it matters;
2. scores by criterion (hierarchy, rhythm, legibility, fit with the brief, image use), feeding the PR 3 bar;
3. runs a taste regression in CI over the 34 evaluation businesses plus new niches, with a variety and mean-score report keyed by prompt and catalog version;
4. lets the clients' choices, redos and approvals tune the catalog's draw weights.

## Goals

- Every built page (up to `MAX_BROWSER_PAGES` = 8) is photographed at 360 and 1280 px and seen by `critic_first`.
- `critic_final` only on doubtful or risky sites; its scores replace the first pass's.
- Criterion scores reach the cascade's bar (`belowBar`) and the stored report.
- Each call is metered under its own task (`critic_first`, `critic_final`).
- CI fails when taste regresses against a committed baseline; the report is an artifact.
- A daily routine turns client behavior into learned variant weights the engine uses.

## Non-goals

- No real AI call in CI or tests (brief rule). The CI regression uses the simulated critic, which scores measurable proxies; the real critic is exercised only in production and in the existing capped evaluator.
- No pixel-diff snapshots (decisão minha: fonts and antialiasing differ between machines, 120+ PNG baselines in git would churn on every intended change; measurable scores and structure catch regressions without that).
- No panel for the new numbers (PR 8).

## Anti-goals

- The critic's opinion never holds a site by itself (PR 3 rule stays). Security never depends on it.
- Learned weights never retire anything, never beat an admin's choice, and never remove the exploration quota.

## Approaches considered

- **A. One strong call per site with every screenshot.** Simple, but 8 pages × 2 widths of images on Opus per round is the most expensive option and ignores the brief's two-pass split. Rejected.
- **B. First pass per page on the cheap model, escalate on doubt (chosen).** Haiku sees each page (2 images); a doubtful or risky site gets one Opus call on the home and the two worst pages. Matches the brief and keeps cost near the old single call.
- **C. Only measurable checks, no model.** Free and deterministic, but cannot judge fit or generic copy. Kept as the simulated critic (tests, CI, development), not as production.

## Design

### Screenshots and page metrics (`packages/reviewer/src/browser-checks.ts`)

- Every page opened (home first, up to 8) is photographed at the `screenshotWidths` (default 360 and 1280), not only the home. `Screenshot` gains `path` (the page path, `/` for the home).
- New `PageMetrics` per page and width, read in the page with one `evaluate`: `h1Px`, `bodyPx` (most common paragraph size), `maxLineChars` (longest paragraph line, estimated from width and font size), `sectionHeights` (px), `images` (`{ real, total }`, real = loaded `<img>` with natural width ≥ 200), `ctaAboveFold` (the first button/link styled as a call to action is above 900 px). `BrowserResult` gains `metrics: PageMetrics[]`.

### Criteria and the answer (`packages/reviewer/src/critic.ts`, new)

- `criticCriteria = ["hierarchy", "rhythm", "legibility", "briefFit", "imageUse"]`, each 0–100.
- `overallOf(criteria)`: the mean, rounded (decisão minha: equal weights; the brief names no weighting).
- `criticAnswerSchema`: `{ criteria, findings }` with the agent's existing finding shape (categories unchanged, so `generic-copy`, `invented-fact`, `portuguese` keep working). The score is computed by us from the criteria, never taken from the model (decisão minha: one source of truth).
- `CRITERION_FLOOR = 40`: any criterion under it puts the site below the bar, like an overall under `AGENT_SCORE_THRESHOLD` (60).

### Two passes (`TwoPassCritic implements ReviewerAgent`)

- `AgentInput` gains `pages: { path: string; html: string }[]`, `metrics` and the category risk (from `riskOf`). `AgentResult` gains `criteria?`, `escalated?: boolean` and `calls: { task: "critic_first" | "critic_final"; model; usage; costUsd }[]` (the old single `call` is replaced).
- First pass: one call per page with that page's two screenshots and text (`critic_first` model). Site criteria = per-criterion mean over pages, the home counted twice (decisão minha: the home is what everyone sees).
- Doubtful (any one escalates): overall within ±10 of the threshold (50–70); a criterion under the floor; a high finding; the category's risk is `high`; a first-pass answer invalid or missing. **Decisão minha** on the band: 10 points.
- Final pass: one `critic_final` call with the home and the two lowest-scored other pages (both widths, at most 6 images). Its criteria and findings replace the first pass's; first-pass findings on pages the final call did not see are kept.
- A final call that fails keeps the first pass's result plus an `agent:unavailable` note (as today).
- Prompt versions: `CRITIC_FIRST_PROMPT_VERSION`, `CRITIC_FINAL_PROMPT_VERSION` (`critic-first-2026-12-10.1`, `critic-final-2026-12-10.1`). The system text keeps the data delimiting and the "what not to report" list from the current reviewer prompt, and describes each criterion.
- `reviewerAgentFromEnv` returns the two-pass critic (models `critic_first` and `critic_final`) in live mode, the simulated critic otherwise.

### Simulated critic

Deterministic, from metrics and config, so CI can track taste without a model:

- hierarchy: h1/body ratio (≥ 2.2 → 100, falling to 40 at 1.3), minus 20 when the call to action is not above the fold on 360 px;
- rhythm: coefficient of variation of section heights per page (too uniform < 0.15 or too erratic > 1.2 lose points) and repeated section titles (the existing repetition rule);
- legibility: body size (≥ 16 px at 360) and line length (45–80 characters at 1280 is 100);
- briefFit: 100 less the existing generic-copy and Portuguese findings' weights;
- imageUse: real images vs image slots; no photo at all with an image-led hero loses points, a site that hides photo slots when there are none keeps 100.

Exact curves are left to the builder within these anchors; they are versioned as `SIMULATED_CRITIC_VERSION` and covered by tests.

### Review loop, cascade and pipeline

- `reviewSite` passes every page and the metrics to the agent; `ReviewReport` gains `criteria?` and `escalated?`; `belowBar` adds "a criterion under the floor".
- The cascade compares stages by overall score as today.
- The pipeline meters each call in `calls` under its own task. The stored report gains `criteria` and `escalated`.

### Taste regression in CI (`apps/jobs/src/taste/`)

- Set: the 34 evaluation businesses plus 7 new niches, one per family the set does not cover (health, automotive, home-services, retail, education, professionals, pet-agro-institutions), fictional, in `packages/ai/src/evals/niches.ts` (decisão minha: one per uncovered family).
- For each: the real directions job in simulated mode (as the contact sheet does), each of the 3 directions built (the job already builds each direction and hands its `distDir` to the injected `Screenshotter`; the regression injects one that runs the checks and returns no images), the browser checks with metrics, the simulated critic. One state (good photos) in CI (decisão minha: time budget); `--states all` locally.
- Report (`taste-report.json` and `.md`): per business the 3 overall scores and mean; per criterion means; variety (distinct page structures, personalities, heroes, font pairs, layouts, pieces, reusing `evals/variety.ts`); header with `ART_DIRECTOR_PROMPT_VERSION`, `CRITIC_*_PROMPT_VERSION`, `SIMULATED_CRITIC_VERSION` and a catalog fingerprint (16 hex of the sorted variant ids and versions, fonts and ornament sets).
- Gate against `docs/ai-evals/taste-baseline.json`: fail when the global mean drops more than 2 points, any business's mean drops more than 8, or any variety count falls under 95% of the baseline. `--update` rewrites the baseline (a reviewed change). A new business absent from the baseline is reported, not failed.
- CI: a new job "Taste regression" in `ci.yml`, in parallel with the main job, uploading the report.

### Learned weights (`catalog_learned_weights`)

- Signals per variant (hero and section variants): `suggested` (direction rows that used it), `chosen` (the site's `approved_direction` used it), `redone` (shown in a round before the site's last round, so the client asked for more), `approved` (chosen and the site has `approved_at`).
- Weight (pure `learnedWeight` in `packages/engine/src/weights.ts`): `rate = (chosen + approved + 2) / (suggested + redone/2 + 6)`, `weight = clamp(3 × rate, 0.5, 2)`, and 1 until `suggested ≥ 5`. Decisão minha: a prior of 2 in 6 (the expected one-in-three choice), half weight for a redo, approval counts as a second vote, floor 0.5 so nothing disappears, cap 2 under the admin's 3.
- Admin states win: retired is 0, recommended is 3; otherwise the learned weight, else 1. `activeVariants` keeps using admin retirements only.
- Table `catalog_learned_weights (kind 'variant', ref, weight numeric 0.5–2, suggested, chosen, redone, approved, updated_at)`, RLS on, server only. Composition rows are stored too (for the PR 8 panel) but not used in the draw (the engine draws compositions only through the admin's recommended list).
- A daily Trigger.dev schedule (`catalog-learning`, off-peak cron) recomputes everything from `site_directions` and `sites` and upserts. The directions job reads the table with `catalog_weights`.

## Constraints

- AI rules unchanged: client text delimited, JSON validated, no URL or script, no secrets to the model.
- Tests never call a real model, Cloudflare, Stripe or email.
- Cost: first pass at Haiku prices on ≤ 8 pages, final pass on Opus only when doubtful; measured and compared with the target (US$ 0.7–0.9 per site).

## Left to the builder

Exact simulated curves within the anchors above; prompt wording; how the report lays out its tables.

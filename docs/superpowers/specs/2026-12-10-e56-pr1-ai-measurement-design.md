# E56 PR 1: measurement and a model per task (design)

Owner's spec: the E56 prompt, section "PR 1 — Medição e modelo por tarefa". The owner opted out of
questions for this front; every call below not in the spec is marked **my call**.

## Intent

Before PRs 2 to 7 give the AI more freedom, measure what the AI costs and how good each model is
per task, so the model of each task is chosen by numbers, not by guess, and a hard ceiling keeps
any single site from costing more than planned (target: US$ 0.7 to 0.9 per site).

## Goals

1. One environment variable per task, each falling back to `AI_MODEL_ID`.
2. The cost log knows the new tasks; old rows (`review`, `rewrite`) stay valid.
3. A per-site ceiling, `AI_MAX_COST_PER_SITE_USD` (default 2).
4. Prompt caching on the fixed parts, with the saving shown.
5. A real-model evaluator with a US$ 15 ceiling, run where the key already lives.
6. A visual baseline (contact sheet) for the before and after of PRs 4 to 7.
7. The costs panel: per task, model and site, a projection, and an alert above US$ 1.2 per site.

## Non-goals

- Changing any model in production. The suggested defaults (Opus for brief, directions,
  critic_final, compliance; Sonnet for copy, assets; Haiku for classify, critic_first, repair)
  are applied only after the evaluator's numbers, by setting the variables in Trigger.dev, an
  owner step (`docs/owner-steps.md`). **My call:** the code keeps `AI_MODEL_ID` as the only
  default, so merging this PR changes nothing in production.
- The brief, assets, classify and compliance tasks themselves (PRs 2, 3 and 6). Their models
  are resolved now; nothing calls them yet.

## Anti-goals

- Any real AI call in tests or CI. The evaluator is the only real call, manual, with a ceiling.
- A weaker safety net: the reviewer's checks are never skipped for cost.

## Decisions

### Model per task

- `ModelTask` = `brief | directions | copy | assets | classify | critic_first | critic_final |
  compliance | repair`. `modelIdFor(task, env)` reads `AI_MODEL_<TASK>` (upper case), else
  `AI_MODEL_ID`. `modelsFromEnv(env)` returns one `ModelClient` per task, sharing one client per
  distinct model id. Simulated mode: one simulated client for all.
- What runs on which task today (**my call**, from the spec's mapping):
  - art director → `directions`;
  - copy writer and copy editor → `copy`;
  - copy redone with notes (the reviewer's or the team's) → `repair`, metered `repair`;
  - reviewer agent → `critic_final`, metered `critic_final`. `critic_first` stays unused until
    PR 3/7 adds a cheap first pass with gates; using a cheaper model for the only review today
    would weaken the net before the gates exist.
- Cache keys use the model of the task, so changing one task's model never serves another
  model's cached answer.

### Cost log

- Migration: the `ai_calls.task` check accepts the 9 tasks plus `review` and `rewrite`. New code
  never writes the two old ones. The panel labels all 11.

### Per-site ceiling

- `AI_MAX_COST_PER_SITE_USD`, default 2, read in `limitsFromEnv`. It is the site's total AI cost,
  all time (`ai_calls` sum), checked before every director call (directions and copy).
- At the ceiling the director does not call the model: `LimitReached("Este site chegou ao teto
  de custo de IA; o motor seguiu sozinho.")`, which the existing fallback path turns into an
  engine-only result and a `fallback` event with the reason (logged by the jobs).
- **My call:** the reviewer agent is not blocked by the ceiling (it is the safety net and at most
  3 calls), but its cost counts in the site's total.
- `UsageStore.siteSpend?(siteId)`: memory store sums its logged calls; Supabase store sums
  `ai_calls.cost_usd` for the site. A store without it skips the check.

### Prompt caching

- Minimum cacheable prefix on the 5.5 models is 512 tokens; at most 4 breakpoints (claude-api
  skill, prompt caching reference).
- `ModelRequest.reference?: string`: fixed reference text sent as a second system block, both
  blocks with `cache_control` (2 breakpoints). The art director's catalog menu moves from the
  user turn to `reference` (stable per family and photo state, so sites of the same family reuse
  it). The copy playbooks already sit in the cached system block. The block catalog arrives with
  PR 4 and goes in `reference` too.
- Saving shown in the panel per model: `cache_read_tokens` and the estimate
  `cache_read_tokens × (input − cacheRead price)`, prices from `packages/ai/src/prices.ts`
  (exported as `@brotasites/ai/prices`, a module with no SDK import).

### Evaluator with real models

- The Anthropic key lives in Trigger.dev (production jobs), not in GitHub Actions (only
  `TRIGGER_ACCESS_TOKEN` and Cloudflare secrets are there). So: a Trigger.dev task `ai-eval`,
  manual only (no schedule), payload `{ models?, businesses?, capUsd? }`, defaults the three 5.5
  models, all 34 businesses, cap 15.
- **My call:** per business and model it runs the three text tasks: directions (round 0), copy
  (writer + editor), repair (copy with a fixed reviewer note). Order is business-major with the
  models inside, so a run stopped by the ceiling still compares the models on the same
  businesses.
- Ceiling: a `BudgetedModelClient` shared by the run refuses a call once spent ≥ cap − US$ 0.50
  (the largest single call stays below that), so the total never passes the cap; the report says
  it stopped and where.
- Metrics per model and task: calls, valid JSON rate, answers with invented facts, answers with
  banned phrases, generic heroes (copy), cost, cost per business.
- `recommend()`: per task, the cheapest model whose numbers tie with the best one (valid JSON
  within 2 points, and no more invented facts, banned phrases or generic heroes than the best);
  otherwise the best. Only a tie moves a task to a cheaper model.
- The report (markdown + JSON) is saved in a new table `ai_eval_runs` (service role only, RLS on,
  no client access) and printed in the run log. I read it with the Supabase connector and commit
  it to `docs/ai-evals/`. Running it is an owner step (it spends real money).

### Visual baseline

- `pnpm --filter @brotasites/jobs contact-sheet [--out dir] [--businesses n]`: each of the 34
  businesses × 4 states (good photo, weak photo, no photo, long text) goes through the real
  directions job in simulated mode (MemoryStore), which builds the 3 directions; each build is
  photographed at 390 px and 1280 px, full page cut at 3,000 px, and one JPEG sheet per business
  is composed (rows: directions; columns: states × widths), plus `index.html`.
- Photos: the 1.2 fixture's photos (Padaria do Zé) for every business; weak = cropped, small,
  soft, low quality (as `variant-states.mjs` does); sharp is resolved from Astro, no new
  dependency. **My call:** the sheets go to `docs/ai-evals/baseline-2026-12-10/` (one JPEG per
  business, kept small); the full-size PNGs stay out of the repository.
- The `impeccable` critique of the sheet is recorded next to it.

### Panel (Custos)

- New SQL in `private.admin_costs`: `byTaskModel` (task, model, calls, usd, input, output, cache
  read and write tokens), `last7Usd` (projection base) and `perSite.average` already exists.
- Page: a "Por tarefa e modelo" table, cache saving per model, projection of the month
  (last 7 days' average × 30) and of the cost per site against the target, and an alert notice
  when the average per site passes `limits.ai.alertAveragePerSiteUsd` (1.2, in
  `config/limits.ts`).

## Left to the builder

Exact copy of the panel labels (pt-BR, following `docs/platform-copy.md`), table layout, the
sheet's exact pixel sizes within the size budget.

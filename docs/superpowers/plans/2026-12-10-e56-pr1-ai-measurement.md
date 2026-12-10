# E56 PR 1: Measurement and a Model per Task Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Choose each AI task's model by measured numbers, cap the AI cost per site, cache the fixed prompt parts, and record a visual baseline before PRs 2 to 7.

**Architecture:** `packages/ai` resolves one `ModelClient` per task from the environment and meters every call under the new task names; the spending guard gains a per-site total. A manual Trigger.dev task runs the real-model evaluator under a US$ 15 cap and stores its report in Supabase. A jobs CLI builds the contact sheet in simulated mode. The admin costs page reads a richer `admin_costs`.

**Tech Stack:** TypeScript, Vitest, Supabase SQL (plpgsql), Trigger.dev v4, Playwright/Chromium, Next.js.

**Spec:** `docs/superpowers/specs/2026-12-10-e56-pr1-ai-measurement-design.md`

## Global Constraints

- No real AI, Cloudflare, Stripe or email call in tests. The evaluator is the only real call, manual, capped at US$ 15.
- Model ids only from the environment; the code default stays `AI_MODEL_ID` (no production change on merge).
- Variables: `AI_MODEL_BRIEF`, `AI_MODEL_DIRECTIONS`, `AI_MODEL_COPY`, `AI_MODEL_ASSETS`, `AI_MODEL_CLASSIFY`, `AI_MODEL_CRITIC_FIRST`, `AI_MODEL_CRITIC_FINAL`, `AI_MODEL_COMPLIANCE`, `AI_MODEL_REPAIR`; `AI_MAX_COST_PER_SITE_USD` default 2.
- `ai_calls.task` accepts the 9 tasks plus `review` and `rewrite`; new code never writes the old two.
- pt-BR for UI copy and messages shown to people; English for code and docs.
- No new dependency; sharp is resolved from Astro.

## Review Focus

- `AI_MODEL_<TASK>` set to an empty string or spaces: falls back to `AI_MODEL_ID`, never an empty model id (Task 1 test).
- A site already over the ceiling asking for a redo: directions come from the engine with the reason in the fallback event, never an error (Task 3 test).
- Cache keys of two tasks on different models never collide (Task 2 test: changing `AI_MODEL_COPY` misses the copy cache).
- The evaluator cap with a call that would pass it: refused before the call, report marked stopped (Task 5 test).
- An `admin_costs` with no rows (fresh database): the page still renders, projection shows "sem dados" (Task 7, e2e fixture with empty arrays).

---

### Task 1: Model per task from the environment

**Files:** Modify `packages/ai/src/config.ts`, `packages/ai/src/index.ts`, `.env.example`, `apps/jobs/src/env.ts` (BUILD_ENV unchanged). Test `packages/ai/test/models.test.ts`.

**Interfaces:**
- Produces: `type ModelTask = "brief"|"directions"|"copy"|"assets"|"classify"|"critic_first"|"critic_final"|"compliance"|"repair"`; `MODEL_TASKS: readonly ModelTask[]`; `modelIdFor(task: ModelTask, env: Env): string | undefined`; `type TaskModels = Record<ModelTask, ModelClient>`; `modelsFromEnv(env: Env): TaskModels`.

- [ ] Test: `modelIdFor("copy", {AI_MODEL_ID:"a", AI_MODEL_COPY:"b"}) === "b"`; `modelIdFor("copy", {AI_MODEL_ID:"a", AI_MODEL_COPY:"  "}) === "a"`; live `modelsFromEnv` with only `AI_MODEL_ID` gives 9 clients with that id, the same instance; with `AI_MODEL_REPAIR` set, `repair` has its own id; live with no id for a task throws naming `AI_MODEL_ID`; simulated returns simulated clients.
- [ ] Implement; `modelFromEnv` stays (reviewer and evals use it) and equals `modelsFromEnv(env).directions` semantics for `AI_MODEL_ID`.
- [ ] `.env.example`: the 9 variables commented out with the suggested defaults and "only after the evaluator's numbers".
- [ ] Run `pnpm --filter @brotasites/ai test`; commit "Resolve one AI model per task from the environment".

### Task 2: Director and reviewer on their task's model, new metered tasks

**Files:** Modify `packages/ai/src/limits.ts`, `director.ts`, `config.ts` (`aiProviderFromEnv`), `packages/reviewer/src/agent.ts`, `apps/jobs/src/pipeline.ts`; migration `supabase/migrations/20261217000000_ai_tasks.sql`; tests `packages/ai/test/cost-log.test.ts`, `packages/ai/test/director-models.test.ts`, `packages/reviewer/test/agent.test.ts`, `apps/jobs/test/pipeline.test.ts`, `supabase/tests/local/ai_tasks.sql`.

**Interfaces:**
- Consumes: Task 1 `TaskModels`, `modelsFromEnv`.
- Produces: `MeteredTask = ModelTask | "review" | "rewrite"`; `AiDirectorOptions.models?: Partial<TaskModels>` (falls back to `model`); `reviewerAgentFromEnv` uses `modelsFromEnv(env).critic_final`; pipeline logs reviewer calls as `critic_final`.

- [ ] Tests (ScriptedModelClient per task): directions request goes to the `directions` client; copy without notes to `copy` (writer and editor); copy with notes to `repair`, metered `repair`; cache key with a different copy model misses. Pipeline test: reviewer call logged with task `critic_final`. SQL test: insert with task `critic_first` ok, `review` ok, `bogus` fails.
- [ ] Implement; migration drops and re-adds the check constraint (`ai_calls_task_check`) with the 11 values.
- [ ] Run ai, reviewer, jobs tests and `bash supabase/tests/local/run.sh`; commit "Route each AI call to its task's model and meter the new tasks".

### Task 3: Per-site ceiling

**Files:** Modify `packages/ai/src/limits.ts`, `config.ts`, `apps/jobs/src/supabase-store.ts`; tests `packages/ai/test/limits.test.ts`, `apps/jobs/test/supabase-store.test.ts` (if present, else pipeline test with memory store).

**Interfaces:** `LimitsConfig.maxCostPerSiteUsd: number` (default 2, env `AI_MAX_COST_PER_SITE_USD`, invalid or ≤0 → default); `UsageStore.siteSpend?(siteId: string): Promise<number>`; `MemoryUsageStore.siteSpend` sums `calls` by siteId.

- [ ] Tests: after logged calls of 2.0 for site A, `admit` for A throws `LimitReached` matching /teto de custo/; site B admitted; a director call for A returns `source: "engine"` with a fallback event carrying the reason; `limitsFromEnv({AI_MAX_COST_PER_SITE_USD:"x"}).maxCostPerSiteUsd === 2`.
- [ ] Implement; message: "Este site chegou ao teto de custo de IA; o motor seguiu sozinho." Supabase: `select cost_usd from ai_calls where site_id = ?` summed.
- [ ] Commit "Cap the AI cost per site".

### Task 4: Cache the fixed parts

**Files:** Modify `packages/ai/src/model.ts` (`ModelRequest.reference?: string`), `anthropic.ts`, `director.ts`, `package.json` (export `./prices`); test `packages/ai/test/anthropic.test.ts`, `director-models.test.ts`.

- [ ] Tests: with `reference`, the request body's `system` has 2 text blocks, both with `cache_control: {type:"ephemeral"}`, reference second; without it, one block (as today). The directions request has the catalog in `reference` and not in `prompt`.
- [ ] Implement; bump `ART_DIRECTOR_PROMPT_VERSION`.
- [ ] Commit "Cache the art director's catalog as a fixed system block".

### Task 5: Real-model evaluator

**Files:** Create `packages/ai/src/evals/models.ts` (`BudgetedModelClient`, `evaluateModels`, `recommend`, `reportMarkdown`), `apps/jobs/src/trigger/ai-eval.ts`; modify `packages/ai/package.json` (script `eval:models`), `packages/ai/src/evals/run.ts`? (no), migration `supabase/migrations/20261217000000_ai_tasks.sql` adds `ai_eval_runs`; tests `packages/ai/test/eval-models.test.ts`.

**Interfaces:** `new BudgetedModelClient(inner: ModelClient, budget: {capUsd: number; reserveUsd: number; spentUsd: number})`; throws `BudgetExceeded` (non-retryable ModelError subclass) before a call when `spentUsd >= capUsd - reserveUsd`. `evaluateModels(options: {models: ModelClient[]; businesses?: number; capUsd?: number}): Promise<ModelEvalReport>`; `ModelEvalReport = {stopped: boolean; stoppedAt?: string; spentUsd: number; rows: TaskRow[]; recommendation: Record<"directions"|"copy"|"repair", string>}`; `TaskRow = {model; task; calls; validJson; inventedFacts; bannedPhrases; genericHeroes; costUsd; businesses}`.

- [ ] Tests (scripted/simulated clients): budget refuses the call that would pass the cap and the report is `stopped`; rows per model × task; `recommend` picks the cheaper model on a tie and the better one otherwise (valid JSON 100 vs 97 → better).
- [ ] Trigger task `ai-eval`: no schedule, reads key and models from env, inserts `{report, markdown}` into `ai_eval_runs`, logs the markdown.
- [ ] Commit "Add the capped real-model evaluator".

### Task 6: Contact sheet baseline

**Files:** Create `apps/jobs/src/contact-sheet/{states.ts,cli.ts}`; `apps/jobs/package.json` script `contact-sheet`; test `apps/jobs/test/contact-sheet.test.ts` (states only: long text fits schema limits, none has no photos, weak marks photos weak).
- [ ] Run it; commit sheets under `docs/ai-evals/baseline-2026-12-10/` with `index.html` and `critique.md` (impeccable).
- [ ] Commit "Record the visual baseline contact sheet".

### Task 7: Costs panel

**Files:** migration (same file) replaces `private.admin_costs` adding `byTaskModel`, `last7Usd`; `apps/platform/src/config/limits.ts` (`ai.alertAveragePerSiteUsd: 1.2`); `app/(app)/admin/custos/page.tsx`; `lib/admin/ai-costs.ts` (pure: `cacheSavingUsd(model, cacheRead)`, `monthProjection(last7Usd)`, `perSiteAlert(average, limit)`), test `lib/admin/ai-costs.test.ts`; e2e fixture and spec for custos.
- [ ] Tests first for the pure helpers and the e2e (table rows, alert text when average 1.5, no alert at 0.8).
- [ ] dataviz checks; ux-laws review.
- [ ] Commit "Show cost per task and model with projection and alert".

### Task 8: Docs and verification

- [ ] `docs/ai-and-reviewer.md` (models per task, ceiling, caching, evaluator), `docs/owner-steps.md` (run `ai-eval`; then set the variables), `docs/ai-evals/README.md`, `.env.example`.
- [ ] lint, typecheck, vitest, SQL, e2e, build; independent review; PR.

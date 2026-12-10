# AI evaluations (E56)

Two kinds of record live here.

## Real-model evaluations

Made by the Trigger.dev task `ai-eval` (`apps/jobs/src/ai-eval.ts`, `packages/ai/src/evals/models.ts`), run by hand by the owner (`docs/owner-steps.md`, "AI measurement and a model per task"). Each run:

- sends the same evaluation businesses (`packages/ai/src/evals/businesses.ts`, 30 today) through each model on three text tasks: `directions`, `copy` and `repair` (copy redone with a fixed reviewer note);
- counts, per model and task: calls, valid JSON, answers with invented facts, banned phrases or a generic hero (all caught and thrown away by the checks; they cost a retry), and cost;
- never spends past its cap (US$ 15 by default, never higher): calls past it are refused, and the run stops between businesses while there is room for a whole one, so every model is measured on the same businesses;
- recommends a model per task: the best by valid JSON and then fewest problems; a cheaper model takes the task only on a tie (valid JSON within 2 points and no more problems of any kind).

The report is saved to `ai_eval_runs` and copied here as `YYYY-MM-DD-models.md`.

## Visual baselines

`baseline-YYYY-MM-DD/`: one contact sheet per business (JPEG), with a row per state (good photo, weak photo, no photo, long text) and the three directions side by side, desktop and phone, full page cut at 3000 px. Made in simulated mode (no API call) with `pnpm --filter @brotasites/jobs contact-sheet`. `index.html` shows them all; `critique.md` is the design critique of the baseline. Later PRs compare against these sheets.

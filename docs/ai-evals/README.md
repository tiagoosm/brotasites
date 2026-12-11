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

## Taste regression (E56 PR 7)

`pnpm --filter @brotasites/jobs taste-regression` sends the 30 evaluation businesses (the brief said 34; the set has 30) and 7 niche businesses (one per family the set does not cover: `niches` in `packages/ai/src/evals/businesses.ts`), with good photos, through the real directions job in simulated mode (no API call). Each of the 3 directions is built, measured in the browser at 360 and 1280 px, and scored by the simulated critic (`docs/ai-and-reviewer.md`, "Visual critic"). The report (`taste-report.json` and `.md`, a CI artifact) gives each business's scores, the mean of each criterion, variety counts (page structures, compositions, heroes, font pairs, palettes, layout arrangements), the grave problems the measured checks found, and the versions it ran with: art director prompt, critic prompts, simulated critic and a fingerprint of the catalog (variants with their versions, font pairs, ornament sets).

CI ("Taste regression") compares it with `taste-baseline.json` and fails when the mean over the shared businesses drops more than 2 points, one business drops more than 8, a variety count falls under 95% of the baseline, or the measured checks find more grave problems. A business new to the set is noted, not failed. An intended change (a new prompt, catalog or curve) updates the baseline in the same pull request with `--update`, so the change shows in the diff. Without a committed baseline the run fails at once (comparing a run with itself would always pass); only `--update` writes one.

Limits: the simulated critic measures proxies (sizes, spacing, images, the text rules), not taste itself; the real critic runs in production and its scores are stored with each report. The measurements are taken from computed styles and box sizes, so they do not depend on the machine's fonts, except section heights, which can move a few pixels.

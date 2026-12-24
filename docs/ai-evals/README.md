# AI evaluations (E56)

Two kinds of record live here.

## Real-model evaluations

Made by the Trigger.dev task `ai-eval` (`apps/jobs/src/ai-eval.ts`, `packages/ai/src/evals/models.ts`), run by hand by the owner (`docs/owner-steps.md`, "AI measurement and a model per task"). Each run:

- sends the same evaluation businesses (`evalBusinesses` in `packages/ai/src/evals/businesses.ts`: the 30 businesses and the 7 niches; the first ten are one per family, so `{"businesses": 10}` covers every family) through each model on three text tasks: `directions`, `copy` and `repair` (copy redone with a fixed reviewer note);
- counts, per model and task: calls, valid JSON, answers with invented facts, banned phrases or a generic hero (all caught and thrown away by the checks; they cost a retry), and cost;
- never spends past its cap (US$ 15 by default, never higher): calls past it are refused, and the run stops between businesses while there is room for a whole one, so every model is measured on the same businesses;
- recommends a model per task: the best by valid JSON and then fewest problems; a cheaper model takes the task only on a tie (valid JSON within 2 points and no more problems of any kind).

The report is saved to `ai_eval_runs` and copied here as `YYYY-MM-DD-models.md`.

## Visual baselines

`baseline-YYYY-MM-DD/`: one contact sheet per business (JPEG; the evaluation set and, since E62, the niches), with a row per state (good photo, weak photo, no photo, long text) and the three directions side by side, desktop and phone, full page cut at 3000 px. Made in simulated mode (no API call) with `pnpm --filter @brotasites/jobs contact-sheet`. `index.html` shows them all; `critique.md` is the design critique of the baseline. Later PRs compare against these sheets.

## Taste regression (E56 PR 7)

`pnpm --filter @brotasites/jobs taste-regression` sends the 30 evaluation businesses (the brief said 34; the set has 30) and 7 niche businesses (one per family the set does not cover: `niches` in `packages/ai/src/evals/businesses.ts`), with good photos, through the real directions job in simulated mode (no API call). Each of the 3 directions is built, measured in the browser at 360 and 1280 px, and scored by the simulated critic (`docs/ai-and-reviewer.md`, "Visual critic"). The report (`taste-report.json` and `.md`, a CI artifact) gives each business's scores, the mean of each criterion, variety counts (page structures, compositions, heroes, font pairs, palettes, layout arrangements), the grave problems the measured checks found, and the versions it ran with: art director prompt, critic prompts, simulated critic and a fingerprint of the catalog (variants with their versions, font pairs, ornament sets).

Two edge cases run with them since E63 (`edgeCases`): a business with enough services to earn their own page, and one with almost no text and no photo. The run also counts the polish checks (`docs/ai-and-reviewer.md`, "Polish checks"): how many directions have each small defect. A count may only go down.

CI ("Taste regression") compares it with `taste-baseline.json` and fails when the mean over the shared businesses drops more than 2 points, one business drops more than 8, a variety count falls under 95% of the baseline, or the measured checks find more grave problems, or a section variant newly scores under 4 on the finish rubric (E57 PR 5; the report lists the lowest and mean finish per variant, keyed by the variant id or `layout:<section>-<arrangement>` on the home, `teaser:<id>` for a short section that links to its own page, and `page:<id>` for a section of an own page). A business new to the set is noted, not failed. An intended change (a new prompt, catalog or curve) updates the baseline in the same pull request with `--update`, so the change shows in the diff. Without a committed baseline the run fails at once (comparing a run with itself would always pass); only `--update` writes one.

Baseline of 2026-12-24 (E62 PR 1), on purpose: hero layouts went from 8 to 6 because `hero-bento` and `hero-collage` were retired with the loose shapes (owner's choice). The mean stayed at 100; compositions went from 105 to 108, font pairs from 18 to 20 and palettes from 78 to 89. E62 PR 3 updated it again after the color climates: compositions 108 to 106, palettes 89 to 91, mean still 100.

Limits: the simulated critic measures proxies (sizes, spacing, images, the text rules), not taste itself; the real critic runs in production and its scores are stored with each report. The measurements are taken from computed styles and box sizes, so they do not depend on the machine's fonts, except section heights, which can move a few pixels.

## End of E56 (2026-12-11)

- `baseline-2026-12-11/`: the same contact sheets on the code at the end of E56. `critique.md` there compares them with the PR 1 baseline (`baseline-2026-12-10/`): long service lists are fixed (they move to their own page), weak photos are partly fixed, and the display-year overlap and the long name in the hero are still open.
- `variety-2026-12-11.md`: variety against the PR 1 baseline (compositions 186 to 234, font pairs 9 to 20, 79 of 270 directions with their own block layout, 22 distinct generated pieces).
- `cost-2026-12-11.md`: the real cost so far (one test site on the old pipeline, US$ 1.53) and the estimate for the E56 pipeline (about US$ 0.31 a typical site, 0.59 a busy one, against the US$ 0.70–0.90 target). The real-model evaluator is still an owner step.
- The team reads the same measures over real sites on "Qualidade › IA e gosto" (`/admin/qualidade/ia`) and "Custos" (`/admin/custos`).

## End of E57 (2026-12-13)

- `baseline-2026-12-13/`: the contact sheets on the code at the end of E57. `critique.md` there compares them with `baseline-2026-12-11/`. New: `logos.jpg` and `logos.json`, Padaria do Zé once per synthetic logo case of E57 PR 2 (black, white JPEG, transparent dark and light, gradient, photo, very wide, very small), drawn from SVG at run time, with the header and plate each direction got (`pnpm --filter @brotasites/jobs contact-sheet --logos`).
- `e57-comparison-2026-12-13.md`: the taste regression and the variety evaluator at the end of E56 against the end of E57, what the smart logo decided for each logo case, and the cost of the `logo_style` task (an estimate: about US$ 0.005 per logo on claude-opus-5-5).

## End of E58 (2026-12-17)

- `baseline-2026-12-17/`: the contact sheets of 12 businesses (one or more per family) on the code at the end of E58. `critique.md` there compares them with `baseline-2026-12-13/`. Since E58 PR 5 the sheet gives the hero the fixture's strong horizontal photo, as the taste run does, so the "Foto boa" rows show the heroes that need one (the immersive hero).
- `e58-comparison-2026-12-17.md`: the taste regression and the variety evaluator at the end of E57 against the end of E58, the hero LCP on a phone, and the cost per site (no new AI call).

## E59 PR 2 (2026-12-22)

- `e59-directions-2026-12-22/`: 10 businesses before and after the color rule of each direction (exact, evolved, contrast), side by side.

## End of E62 (2026-12-24)

- `baseline-2026-12-24/`: the contact sheets of 10 businesses, one per family, with the starting points and color climates. The sheet now also draws the 7 niche businesses, so every family can have one.
- `e62-comparison-2026-12-24.md`: the goals of E62, the taste regression and the variety evaluator before and after, with the reason for each drop, and what the art director is free to choose.

## E63, texts (2026-12-24)

- `e63-texts-2026-12-24.md`: the real texts of 10 businesses, one per family, before and after the new playbooks, with the counts and the cost.
- `e63-comparison-2026-12-24.md`: E63 before and after: the blind test with the owner, small defects, taste, variety and texts.

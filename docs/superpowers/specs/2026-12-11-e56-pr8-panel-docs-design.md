# E56 PR 8: the AI panel, the docs and the closing measurements

## Intent

E56 changed how sites are made: categories without a limit, a review policy without a person by default, blocks, multipage sites, generated pieces, a two-pass visual critic and learned catalog weights. The team needs one place to see whether that machine is healthy and what it costs, and the docs must describe what the code now does. This PR closes E56.

## What already exists (recon)

- Costs per day, task, model, task × model, top sites and accounts, paid/unpaid per site: `/admin/custos` (`admin_costs` RPC over `ai_calls`). The new tasks (`critic_first`, `critic_final`, `compliance`, `assets`, `brief`, `classify`, `repair`) already have labels.
- Categories people asked for: `/admin/categorias`.
- Generated pieces with "Aposentar" / "Reativar": `/admin/catalogo`, "Peças geradas".
- Missing: the critic's criteria and escalations are shown nowhere; there is no view of review incidents; no variety measure over real sites; the learned weights (PR 7) and the evaluator runs (`ai_eval_runs`) have no screen; the cost page has no target per site.

## Goals

1. A page **"IA e gosto"** (`/admin/qualidade/ia`, a second tab of the Qualidade section) with, over a chosen period (7, 30 or 90 days):
   - **Notas visuais**: the mean of each critic criterion and of the score, how many reviews went below the bar, how many escalated to the final critic, and the 10 lowest-scoring sites (link to the site's page). Weekly mean score as a bar chart (the E52 `BarChart`).
   - **Incidentes da revisão**: reviews that ended in `needsAttention`, grouped by the blocking check, with the 10 latest (site, date, reason).
   - **Variedade**: the same counts as the taste regression (`varietyReport`): directions shown, distinct heroes, compositions, font pairs, palettes, structures and arrangements, generated pieces in use; and the share of distinct heroes per direction shown.
   - **Pesos aprendidos**: the 10 variants the clients pushed up the most and the 10 pushed down, with shown / chosen / redone / approved counts and the date of the last recalculation.
   - **Avaliações do modelo**: the evaluator runs (`ai_eval_runs`): date, cap, spent, recommendation per task; "Nenhuma avaliação ainda" when empty.
   - A link to "Peças geradas" in the catalog (the retire button lives there).
2. **Custos**: the mean AI cost per site against the target (US$ 0.70 to 0.90, `limits.ai.targetPerSiteUsd`), next to the existing alert at US$ 1.20.
3. **Site page** (`/admin/sites/[id]`): the last report's criteria and whether it escalated.
4. **Docs**: `categories.md`, `ai-and-reviewer.md`, `hosting.md`, `product.md`, `launch-status.md`, `legal-compliance.md`, `owner-steps.md`, `CLAUDE.md` and `.env.example` checked against the code and brought up to date with E56.
5. **Closing measurements**: rerun the contact sheet and the variety report (simulated, no cost) and compare with the 2026-12-10 baseline; report the real cost per site from production `ai_calls` and the estimate for the new pipeline.

## Non-goals

- No new table or migration: everything reads what PR 1 to PR 7 stored.
- No change to the retire flow for pieces (it exists).
- No real-model evaluator run from here: it runs only in Trigger.dev, costs money and is the owner's step (`docs/owner-steps.md`); this machine has no AI key. The page shows its results once it runs.

## Anti-goals

- Nothing that changes what a client sees or what holds a site.
- No client text, prompt or answer on the panel (the cost log never stores them; the panel never asks).

## Approaches

- **A. One page, computed in a TypeScript route with the shared definitions (chosen).** `GET /api/admin/ai-quality?days=` reads `review_reports`, `site_directions`, `catalog_learned_weights` and `ai_eval_runs` with the service role behind `requireAdmin`, and computes with `varietyReport` (`@brotasites/ai/evals/variety`, already a platform dependency) and pure helpers in `lib/admin/ai-quality.ts`. The panel and the taste regression count variety the same way.
- B. SQL RPCs, like `admin_costs`. Rejected: the variety definitions would be written twice (SQL and TypeScript) and drift from the taste report.
- C. Spread the sections over existing pages (catalog, quality, costs). Rejected: the catalog page is already 448 lines and the team would hunt for the numbers.

## Decisions (mine)

- The page lives under Qualidade, which had one page; the section gets sub-tabs "Qualidade" and "IA e gosto".
- Rows are capped per read (2,000 reports, 3,000 directions in the period) and the page says so when a cap is hit; enough for launch, revisited with volume.
- A review counts for the scores only when it has `criteria` (reports from PR 7 on); older ones are left out, and the page says how many reviews it read.
- "Below the bar" uses the reviewer's own rule (`belowBarCriteria`) through the stored `belowBar` flag; escalation through `escalated`.
- The cost target is a band, shown as text and colour on the existing per-site figure, not a new chart.
- Charts follow the E52 one-hue pattern (dataviz skill); the criteria are a small table, not a chart (five numbers read better as numbers).

## Constraints

- Admin only (`requireAdmin`, `is_admin` and MFA by the layout). Reads use the service role; nothing is written.
- pt-BR copy following `docs/platform-copy.md`; reviewed against `docs/ux-laws.md`.
- Tests: unit tests for the helpers, an e2e spec with the fake Supabase (desktop and phone, axe), screenshots in the PR.

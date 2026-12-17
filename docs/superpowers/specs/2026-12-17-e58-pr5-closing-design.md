# E58 PR 5: closing and comparison (design)

Date: 2026-12-17. Owner's standing rule: proceed without asking; calls recorded here.

## Intent

E58 changed the look of generated sites in four pull requests: the test price (PR 1, not a
look change), the name hero (PR 2), rectangular photos and the immersive hero (PR 3) and the
unified footer in the logo's colors (PR 4). This PR closes the step the way E57 PR 6 closed
E57: it shows the result on the same 12 businesses, measures it with the same tools, brings the
taste baseline up to date and lets the team count the three new checks.

## Goals

1. **Contact sheets** (`docs/ai-evals/baseline-2026-12-17/`): the 12 businesses of the earlier
   sheets, simulated mode, with `critique.md` comparing with `baseline-2026-12-13/` (end of
   E57).
2. **Before and after report** (`docs/ai-evals/e58-comparison-2026-12-17.md`): the taste
   regression at the end of E57 (the baseline committed at `15cba18`) against now, the variety
   evaluator against its E57 numbers, the cost per site (E58 adds no AI call) and the hero LCP
   on a phone (the PR 3 conditions). Tables, not charts (`dataviz`: a few numbers per row).
3. **Taste baseline** updated with `--update` on the final code, so the next PR compares with
   E58's sites.
4. **Panel ("IA e gosto")**: three tiles count the held sites for `hero-extra-text`,
   `hero-scrim-contrast` and `footer-font`, zero included, on a row below the two E57 tiles.
5. **Docs**: `ai-and-reviewer.md`, `launch-status.md`, `product.md`, `docs/ai-evals/README.md`
   and `CLAUDE.md` say what E58 delivered.

## Non-goals and anti-goals

- No real AI call; the cost stays an estimate (no new task to price).
- Never a client image: the sheets use the evaluation businesses' synthetic photos.
- No change to how sites look and no new check or gate: a drop in the taste run would be a bug
  to fix, not a baseline to accept.

## Approaches

1. **Same tools as E57 PR 6, plus the three tiles (chosen).** The sheet, the taste run, the
   variety evaluator and the label map already exist; the report is written from their output.
2. A per-check chart on the panel: rejected, a count per check reads exactly in a tile, and the
   incidents table already lists every check by name.
3. A new database query for the tiles: not needed, the counts come from the same review reports
   as the E57 tiles (`sitesHeldBy`).

## Calls made without the owner

- LCP is measured on the evaluation fixture (`fixture-v13`) with a synthetic photo, E57's layout
  (compact full-bleed hero, `"rich"` footer) against E58's (immersive hero, name hero, `"unified"`
  footer), 412×823, CPU 4x, 150 ms RTT, 1.6 Mbps, 5 cold loads, median. A one-off script, not
  committed (as in PR 3).
- The tiles use the same pt-BR names as `check-labels.ts`.
- Found while making the sheets: the contact sheet still gave the hero the first fixture file by
  name, a 256 px PNG that is never strong, so it could not show the immersive hero. The taste
  run's fix of E58 PR 3 moves into a shared `heroFirst` (`apps/jobs/src/contact-sheet/states.ts`)
  used by both tools; a taste run without `--update` still passes on the committed baseline.

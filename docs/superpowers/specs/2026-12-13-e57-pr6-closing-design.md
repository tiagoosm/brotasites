# E57 PR 6: closing and comparison (design)

## Intent

E57 changed how generated sites look: exact brand colors (PR 1), the smart logo (PR 2), the
visual hero (PR 3), the new footer (PR 4) and richer sections (PR 5). This PR closes the step:
it shows, with the same tools as the E56 baselines, what changed for the 30 evaluation
businesses and for the hard logo cases, records cost, and brings the docs and the team panel
in line with the two new blocking checks ("cor da marca alterada", "logo com contraste ruim").

## Goals

1. **Contact sheet after E57.** Run the contact sheet for the 30 businesses
   (`docs/ai-evals/baseline-2026-12-13/`) and add a logo sheet (`logos.jpg`): one business
   (Padaria do Zé, good photos) per synthetic logo case of PR 2 (solid black, solid white JPEG,
   transparent dark, transparent light, gradient, photo-like, very wide, tiny), three
   directions side by side. `critique.md` compares with `baseline-2026-12-11/`.
2. **Before and after report** (`docs/ai-evals/e57-comparison-2026-12-13.md`): the taste
   regression at the end of E56 (the committed `taste-baseline.json` before E57 PR 1) against
   now (criteria means, grave problems, variety counts), the variety evaluator before and after,
   cost per site with the `logo_style` task added, and what the logo task changes (how many of
   the logo cases moved the header or the font). Tables, not charts (a few numbers per row;
   `dataviz`: a table is the right form here).
3. **Panel (E52, "IA e gosto")**: the incidents table shows each check by its pt-BR name next
   to its code, and two fixed tiles count "Cor da marca alterada" (`brand-color`) and "Logo com
   contraste ruim" (`logo-header`) in the period, zero included.
4. **Docs**: `art-direction.md`, `ai-and-reviewer.md`, `product.md`, `launch-status.md`,
   `CLAUDE.md`, `.env.example` and `docs/ai-evals/README.md` say what E57 delivered.

## Non-goals and anti-goals

- No real AI call (tests, contact sheet and taste regression run simulated). The real-model
  evaluator stays an owner step; the cost of `logo_style` is an estimate marked "to verify".
- Never use a client image: the logos are drawn at run time from SVG, as in PR 2's tests. The
  Soldiers logo is not used.
- No change to how sites look: the taste baseline is not updated (a drop would be a bug).
- No new check or gate; the two checks already block (PR 1, PR 2).

## Approaches

1. **Extend the existing tools (chosen).** A `--logos` flag on the contact sheet and a
   label map in the panel; the report is written from tool outputs. Cheap, and the comparison
   uses the very tools the E56 baselines used, so before and after are like for like.
2. A new comparison script that renders both commits side by side: exact, but it needs the old
   code built in a worktree for 30 × 4 states, doubles a long run, and the committed E56
   sheets already are the "before".
3. Panel only from `findings` in the database with a new query: not needed, the incidents
   already carry the check code.

## Calls I made (owner opted out of questions)

- "Before" is what is committed at the end of E56 (sheets of 2026-12-11, the taste baseline at
  the E56 PR 8 merge); I do not rebuild the old code.
- The logo sheet uses one business so the only thing that changes between rows is the logo.
- Labels live in `apps/platform/src/lib/admin/check-labels.ts`; an unknown code shows the code
  alone.
- The sheet JPEGs stay at the E56 size and quality (about 8 MB for a run).

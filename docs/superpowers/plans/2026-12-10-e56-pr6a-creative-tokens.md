# E56 PR 6a: brief, tuning, fonts and harmonies (implementation plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the art director and the engine a bounded continuous design space (tuning,
harmonies, more fonts) steered by a brief, without free CSS and without losing AA or color-blind
legibility.

**Architecture:** The pieces stay in their current packages:
- `identity.tuning` is an optional, bounded Zod object in the schema;
- the catalog owns the ranges, the harmonies, the CVD check and the CSS variables;
- the engine draws and checks the new pieces;
- the AI adds a `brief` call and the new fields to the composition schema;
- the templates read three new CSS variables and the section order.

**Tech Stack:** TypeScript, Zod 4, Vitest, Astro, Fontsource npm packages (woff2).

**Spec:** `docs/superpowers/specs/2026-12-10-e56-pr6a-creative-tokens-design.md`

## Global Constraints

- **Absent tuning:** it renders exactly as today. Every multiplier defaults to 1, `asymmetry`
  and `ornament` to their neutral values, and the stored section order is kept.
- **Tuning ranges:**
  - `density` 0.8 to 1.2;
  - `display` 0.9 to 1.15;
  - `radius` 0 to 1.5;
  - `asymmetry` 0 to 1;
  - `ornament` 0 to 1;
  - `motion` 0 to 1;
  - every value has 2 decimals.
- **Section order:** hero first, then `cta-final`, then `contato` last. It is a permutation of the
  enabled middle sections. An invalid order is dropped.
- **CVD check:** under protanopia, deuteranopia and tritanopia, the OKLab distance is at least
  0.08 for primary against accent and at least 0.06 for primary against background. The AA
  floors still apply.
- **Fonts:** OFL only, no family with a Reserved Font Name, Latin woff2 subset. Each family goes
  into `THIRD_PARTY_LICENSES.md` and its folder holds its LICENSE.
- **No real AI calls in tests.** No model id in commits or PR body.

## Review Focus

1. A stored identity without `tuning` (1.2 and 1.3 sites) must give byte-identical
   `tokenVariables` apart from the new neutral variables. Test in Task 2.
2. A brand color that is gray, or whose hue sits right where the color-blind simulations merge
   red and green, must still give a palette that passes CVD. Test over 2,000 seeds and brand
   colors in Task 1.
3. A `sectionOrder` naming a disabled or unknown section, or moving `contato`, must be ignored
   and the stored order used. Test in Task 2.
4. When the AI returns tuning outside the personality's sub-range, it is rejected, then retried,
   then the engine is used. Test in Task 4.
5. A redo, or "Outras fontes", over the larger font list must never offer a pair the
   personality cannot use. Covered by the existing redo tests; re-run in Task 5.

---

### Task 1: Harmonies and the CVD check (catalog)

**Files:** Create `packages/catalog/src/cvd.ts`, `packages/catalog/test/cvd.test.ts`. Modify
`packages/catalog/src/palette.ts` and the index exports.

**Produces:**
- `type Harmony = "analoga" | "complementar" | "triade" | "dividida" | "monocromatica"`;
- `harmonies: readonly Harmony[]`;
- `harmonyWeights: Record<Personality, readonly (readonly [Harmony, number])[]>`;
- `cvdIssues(palette): string[]`;
- `PaletteOptions.harmony?: Harmony`.

- [ ] **Test.**
  - `cvdIssues` flags `{primary:"#C0392B", accent:"#27AE60"}` on a white background (red against
    green under deuteranopia).
  - For 2,000 seeds × every personality × brand colors `[undefined, "#808080", "#C0392B",
    "#2E7D32"]` × each harmony, `generatePalette` returns `cvdIssues = []` and `contrastIssues
    = []`.
  - `harmony: "complementar"` puts the accent hue about 180° from the primary (±25°) before the
    floors.
- [ ] **Implement.**
  - Simulation: sRGB → linear → the Machado 2009 matrices at severity 1.0 → OKLab distance.
  - Harmony offsets: analoga ±30, complementar 180, triade 120, dividida 150, and
    monocromatica 0 with a lightness offset.
  - When `harmony` is set, the accent `hueShift` comes from it, otherwise from the recipe.
  - After `enforceContrast`, run `fixCvd`. It steps the accent's L by ±0.04, keeping 3:1 against
    the background, up to 12 steps per side. Then it falls back to monocromatica.
- [ ] **Run** `pnpm --filter @brotasites/catalog test`, **commit.**

### Task 2: Tuning: schema, ranges, CSS and section order

**Files:**
- `packages/schema/src/v1.2/site-config.ts`: `tuningSchema`, `identity.tuning` optional,
  `orderedSections(sections, tuning)`;
- `packages/catalog/src/tuning.ts` (new): `tuningRanges`, `clampTuning`;
- `packages/catalog/src/css.ts`: `Tokens.tuning?`;
- `packages/templates/src/v12/lib/theme.ts`;
- `packages/templates/src/v12/site.css`;
- `packages/templates/src/v12/Page.astro`;
- `packages/templates/src/v13/Home.astro`;
- tests next to each.

**Produces:**
- `type Tuning = z.infer<typeof tuningSchema>`;
- `tuningRanges: Record<Personality, Record<NumericTuningKey, [number, number]>>`;
- `inTuningRange(personality, tuning): boolean`;
- `orderedSections<T extends {id: SectionId}>(sections: T[], order?: SectionId[]): T[]`.

- [ ] **Test.**
  - The schema rejects `density: 1.3` and accepts a missing `tuning`.
  - `tokenVariables` without tuning equals the old output plus `--density:1`, `--asymmetry:0`
    and `--ornament-strength:1`.
  - With `radius: 0`, `--radius-md` is `calc(<old> * 0)`, while pill values (999px) are kept.
  - `orderedSections` follows a valid order. It ignores an order that moves `contato`, that
    names an unknown or disabled section, or that misses one.
- [ ] **Implement.**
  - The CSS uses `.section{padding-block: calc(clamp(...) * var(--density,1))}`.
  - It adds `@media (min-width:900px){.section-head{padding-inline-start:calc(var(--asymmetry,0)
    * 8%)}}`, and scales the pattern and ornament opacity by `var(--ornament-strength,1)`.
  - `display` multiplies `--step-display`. `motion` scales `--anim-shift`, `--anim-enter` and
    `--anim-stagger`, with 0 giving 0.35 of the preset, so motion is never fully static.
- [ ] **Run** schema, catalog and templates tests, plus the templates build, then **commit.**

### Task 3: Engine draws and checks tuning and harmony

**Files:** `packages/engine/src/directions.ts`, `compose.ts`, `features.ts` (unchanged
fingerprint), tests.

**Consumes:** Tasks 1 and 2.

**Produces:**
- `DirectionChoice.harmony?: Harmony`;
- `DirectionChoice.tuning?: Tuning`;
- `DrawOptions.harmony`.

- [ ] **Test.**
  - Engine directions always carry a `tuning` inside the personality's ranges and a valid
    order.
  - `composeDirections` rejects an AI choice with tuning outside the range, with the message
    `"tuning out of range for <personality>"`.
  - The fingerprint is unchanged by tuning.
- [ ] **Implement:** draw tuning with `random.range` in the sub-range, rounded to 2 decimals;
  draw the order by shuffling the middle sections when `random.next() < 0.5`, otherwise keep
  the family order; draw the harmony weighted; pass the harmony to `generatePalette`.
- [ ] **Run** engine tests, **commit.**

### Task 4: AI brief and the composition's new fields

**Files:**
- `packages/ai/src/brief.ts` (new): `briefSchema`, `briefSystem`, `engineBrief(input)`;
- `composition.ts`: `harmony`, `tuning` and `sectionOrder` in the schema;
- `director.ts`;
- `prompts.ts`: `BRIEF_PROMPT_VERSION = "brief-2026-12-10.1"`; bump
  `ART_DIRECTOR_PROMPT_VERSION`;
- `playbooks/common.md`: version 4, "Brief and tuning";
- the simulated model;
- tests.

**Produces:**
- `type Brief = { concept; tone: Tone[]; rhythm; highlight: SectionId[]; avoid: Pitfall[] }`;
- `AiDirector.brief(request): Promise<{brief, source}>`, called inside `generateDirections`.

- [ ] **Test.**
  - A valid brief is sent to the art director as delimited data.
  - A failed brief, twice, falls back to `engineBrief` and the directions still come.
  - The brief is metered as `brief`.
  - Out-of-range tuning from the AI is rejected, retried, then the engine is used (Review Focus
    4).
  - The cache key includes `BRIEF_PROMPT_VERSION`.
- [ ] **Implement.** The `tone` list is acolhedor, sofisticado, direto, alegre, sereno, ousado,
  artesanal, tecnico. The `avoid` list is excesso-de-ornamento, texto-longo-no-hero,
  fotos-escuras, cores-saturadas, layout-apertado, movimento-excessivo.
- [ ] **Run** AI tests, **commit.**

### Task 5: Fonts

**Files:**
- `packages/catalog/fonts/<id>/` (woff2 and LICENSE);
- `packages/catalog/src/fonts.ts`;
- `THIRD_PARTY_LICENSES.md`;
- `packages/templates/src/pages/fonts/` if it lists files.

- [ ] **Fetch** candidate `@fontsource(-variable)/<family>@5` packages with `npm pack` into the
  scratchpad. Keep a family only when its LICENSE has no "Reserved Font Name". Copy the Latin
  woff2 files (normal, plus italic where available) and the LICENSE.
- [ ] **Test** (the existing catalog font tests extended).
  - Every pair's fonts exist on disk.
  - Every family has a LICENSE without "Reserved Font Name".
  - Each personality has at least 3 pairs.
- [ ] **Run** catalog tests, the templates build, the redo tests (Review Focus 5), then
  **commit.**

### Task 6: Variety report and docs

**Files:**
- `packages/ai/src/evals/variety.ts` (new) and its script `eval:variety`;
- `docs/ai-evals/variety-2026-12-10.md`, with a before/after table (the before is computed with
  tuning, harmonies and the new fonts off);
- `docs/art-direction.md` (tuning, harmonies, CVD);
- `docs/ai-and-reviewer.md` (brief);
- `docs/schema-1.2.md` and `docs/schema-1.3.md` (`identity.tuning`).

- [ ] **Test.** `varietyReport(businesses, engine)` returns distinct counts and the min/max of
  each tuning key, computed from the simulated runs.
- [ ] **Run** the full lint, typecheck, test and build, plus the templates, reviewer and jobs
  e2e. **Commit**, request an independent review, fix, then open the PR.

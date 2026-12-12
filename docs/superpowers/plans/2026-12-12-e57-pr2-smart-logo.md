# E57 PR 2: smart logo, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the header, phone menu and footer follow the client's logo (its background, contrast and shape), and the "Do seu jeito" headings take the closest library font to the logo's letters, without changing any site drawn before this PR.

**Architecture:** the cleaning step measures the logo (`LogoFacts`). A pure catalog function `logoHeader(facts, palette)` makes the header decision. The build stores facts and decision in schema 1.3 `brand.logo`, but only for directions marked `features.smartLogo`. Templates read the stored decision; the reviewer re-derives it and blocks on a mismatch. A new cheap vision task `logo_style` runs in the directions job and swaps the `fiel-a-marca` font pair when confidence is ≥ 0.7.

**Tech Stack:** TypeScript, sharp, Zod, Astro, Vitest, Playwright, Supabase migration.

**Spec:** `docs/superpowers/specs/2026-12-12-e57-pr2-smart-logo-design.md`

## Global Constraints

- New config fields are optional and live only in schema 1.3. 1.2 configs and directions without `features.smartLogo` render exactly as before.
- The logo is never recolored, cropped or redrawn. The existing matte stays unchanged.
- No real AI call in tests. The simulated `logo_style` answers with confidence 0.3.
- Test logos are generated with sharp inside the tests. Never use a client image.
- Contrast bars: 4.5:1 for the logo's main color on its header, 3:1 for the button on the header and for the check's floor.
- Copy (pt-BR, exact): low-resolution warning "A logo é pequena e pode aparecer pouco nítida. Se tiver uma versão maior, prefira ela."; finding message "Logo com contraste ruim no cabeçalho."; Custos label "Estilo da logo".
- Never state that the heading font is the logo's font, in any copy.

## Review Focus

1. A transparent PNG whose transparent pixels are RGB black: the matte sees a uniform black border and reports `removed`. It must still classify as `transparent`, not `solid #000000` (Task 1 test "transparent-black-rgb").
2. A logo the matte reduced to nothing, or a 1×1 px logo: facts must still be produced, and nothing may divide by zero (Task 1 test "tiny").
3. A rebuild of a direction drawn before this PR: no `brand.logo`, no `fontMatch`, same CSS (Task 6 test "no marker").
4. Color overrides after approval change the palette: the stored header decision must be re-derived from the final palette, or the check fails the site (Task 6 derives it after overrides; Task 8 test).
5. `logo_style` returns a `fontId` outside the library, or the model call throws: directions are still drawn, and nothing changes (Task 5 tests).

---

### Task 1: Logo facts in the image pipeline

**Files:**
- Modify: `packages/generator/src/image-pipeline.ts` (new `LogoFacts`, field `logo?: LogoFacts` on `CleanImage`)
- Modify: `apps/jobs/src/workspace.ts` (`logoEvidence` gets `facts`; add `logoPng?: { data: string; hash: string }`; add the warning)
- Modify: `packages/engine/src/input.ts` (`LogoEvidence.facts?: LogoFacts`, type re-declared structurally, no generator import)
- Test: `packages/generator/test/logo-facts.test.ts`, `apps/jobs/test/workspace.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface LogoFacts {
    background: { kind: "solid"; hex: string } | { kind: "transparent" } | { kind: "complex"; border: string };
    content: { tone: "light" | "dark" | "mixed"; color: string };
    aspect: number; width: number; height: number;
    shape: "wide" | "square" | "regular"; // wide: aspect ≥ 2.5, square: aspect ≤ 1.3
    lowResolution: boolean; // max side < 200, or shape wide && height < 88
  }
  ```
- `cleanImage(..., {kind:"logo"})` sets `logo`. Workspace `logoEvidence = { dominantColors, backgroundRemoved, facts }`.

- [ ] **Step 1: Write failing tests**, one per synthetic logo, drawn with sharp from an SVG string. Each case lists its input, then the expected facts.
  - `solid black`: 600×200, black background, white text-like rect → `background {kind:"solid", hex:"#000000"}`, `content.tone "light"`, `shape "wide"`.
  - `solid white` (JPEG): white background, dark rect → `solid #FFFFFF`, `tone "dark"`.
  - `transparent dark`: PNG, alpha 0 border, #1A1A1A rect → `transparent`, `tone "dark"`.
  - `transparent light`: #F2F2F2 rect → `transparent`, `tone "light"`.
  - `transparent-black-rgb`: transparent pixels with RGB 0,0,0 and a white rect → `transparent` (not solid).
  - `gradient`: a linear gradient fills the canvas → `complex`, and `border` is a hex.
  - `photo`: random noise canvas → `complex`.
  - `very wide`: 1200×150 → `shape "wide"`, `lowResolution false`.
  - `square`: 400×400 → `shape "square"`.
  - `tiny`: 64×64 → `lowResolution true`; no throw.
- [ ] **Step 2: Run** `pnpm --filter @brotasites/generator test logo-facts`. Expected: FAIL (`logo` undefined).
- [ ] **Step 3: Implement** `logoFacts(source: Buffer, matte: MatteResult, matteColor: string | null): Promise<LogoFacts>`.
  - Transparency is read from the source with `ensureAlpha().raw()` before the matte. If ≥ 60% of the border pixels have alpha < 16, the kind is `transparent`.
  - Otherwise `matte.removed` → `solid` with the median corner hex. `matteUniformLogoBackground` must return `corner: string` (additive field, the behavior is unchanged).
  - Otherwise `complex`, with `border` = the mean border RGB.
  - Content: opaque pixels (alpha ≥ 128) of the matted image. Tone uses relative luminance (`relativeLuminance` from `@brotasites/catalog`): < 0.35 dark, > 0.6 light, else mixed. `color` = the largest 32-step bucket. If there are no opaque pixels, `color` is `#000000` and the tone is `mixed`.
  - Workspace: the logo PNG for vision is made with `sharp(clean.data).resize(512, 512, {fit:"inside", withoutEnlargement:true}).png()`, encoded base64, with a sha256 hash. Push the pt-BR low-resolution warning when `facts.lowResolution`.
- [ ] **Step 4: Run** the generator and jobs tests. Expected: PASS.
- [ ] **Step 5: Commit** "Measure the logo's background, content and shape".

### Task 2: `logoHeader` in the catalog

**Files:**
- Create: `packages/catalog/src/logo-header.ts`, export it from `packages/catalog/src/index.ts`
- Test: `packages/catalog/test/logo-header.test.ts`

**Interfaces:**
- Consumes: `LogoFacts` (re-declared in the catalog as `LogoFactsLike`; the generator type must be assignable to it), `contrastRatio`.
- Produces:
  ```ts
  export interface LogoHeaderDecision {
    background: string; text: "#111111" | "#FFFFFF";
    buttonBg: string; buttonFg: string;
    plate: { color: string } | null;
    source: "site" | "logo" | "picked";
  }
  export function logoHeader(facts: LogoFactsLike, palette: Pick<Palette,"background"|"surface"|"text"|"primary"|"accent"|"onPrimary">): LogoHeaderDecision
  export function logoReads(decision: LogoHeaderDecision, facts: LogoFactsLike): boolean // main color ≥ 3:1 on plate ?? background
  ```

- [ ] **Step 1: Failing tests**, one per spec rule:
  - solid #000000 with a white logo → `background "#000000"`, `source "logo"`, `text "#FFFFFF"`;
  - solid #FFFFFF with a dark logo on a light site → `source "site"`, `background = palette.background`;
  - solid #FFFFFF with a dark logo on a dark site, where the logo fails 4.5:1 → `background "#FFFFFF"`;
  - transparent light logo on a light palette → the first candidate at ≥ 4.5:1 (assert the chosen hex is `palette.text` in a fixture where background and surface fail);
  - transparent mid-grey #777777, where every candidate fails → #000000 or #FFFFFF, whichever is higher;
  - complex → `plate.color === border`, `background = palette.background`;
  - button: the primary if ≥ 3:1 on the background, else `buttonBg = text`, `buttonFg = background`;
  - `logoReads` false for #777777 on #808080.
- [ ] **Step 2: Run** `pnpm --filter @brotasites/catalog test logo-header`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** The site header background is `palette.background` (the header uses `tone-base`). Candidates, in order: background, surface, text, primary, accent, #FFFFFF, #111111.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** "Decide the header color from the logo".

### Task 3: Schema 1.3 `brand.logo` and `brand.fontMatch`

**Files:**
- Modify: `packages/schema/src/v1.3/site-config.ts`; regenerate `docs/site-config.schema.v13.json` (`pnpm --filter @brotasites/schema json-schema`)
- Test: `packages/schema/test/v13-logo.test.ts`

**Interfaces:**
- Produces: `brand13Schema` gets two optional fields:
  - `logo?: { facts: LogoFactsSchema; header: LogoHeaderSchema }` (strict objects; hex via the existing hex schema; `aspect` positive; `width`/`height` positive ints);
  - `fontMatch?: { fontId: string; confidence: number /*0..1*/; reason: string /*≤200*/; applied: boolean; hasText: boolean | null }`.
- [ ] **Step 1: Failing tests:**
  - a 1.3 config with both fields parses;
  - an unknown key in `logo.header` is refused;
  - `confidence: 1.2` is refused;
  - a 1.3 config without them still parses.
- [ ] **Step 2–4:** run the test (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** "Add brand.logo and brand.fontMatch to schema 1.3".

### Task 4: Engine marker and font match

**Files:**
- Modify: `packages/engine/src/features.ts`:
  - `DesignFeatures.smartLogo?: true`;
  - `fontMatch?: FontMatchFeature`;
  - `fingerprintOf` strips both, the way it strips `exactBrand`.
- Create: `packages/engine/src/font-match.ts`; export it.
- Test: `packages/engine/test/font-match.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface FontMatch { fontId: string; confidence: number; reason: string; hasText: boolean | null }
  export type FontMatchFeature = FontMatch & { applied: boolean };
  export const FONT_MATCH_BAR = 0.7;
  export function finishDirections(directions: Direction[], match: FontMatch | null, avoidFontPairs?: ReadonlySet<string>): Direction[]
  ```
- What `finishDirections` does:
  - It marks every direction `features.smartLogo: true`.
  - On `fiel-a-marca`, when `match.confidence ≥ 0.7`, it looks for a pair in `compatibleFontPairs(personality)` whose `heading === match.fontId` and that is not in `avoidFontPairs` (the "Outras fontes" redo). If one exists, it sets `identity.fontPair`, recomputes the fingerprint and features with `featuresOf`, keeps the markers, and records `fontMatch {applied:true}`.
  - When the bar is met but no pair fits, it records `{applied:false}`.
  - Below the bar, it records nothing.
- [ ] **Step 1: Failing tests:**
  - every direction gets `smartLogo`;
  - a high-confidence match whose font has a pair for the personality swaps only `fiel-a-marca`, and `features.fontPair` matches the new pair;
  - confidence 0.5 leaves the pair unchanged and adds no `fontMatch`;
  - a font with no pair for the personality → `applied:false`, pair unchanged;
  - an `avoidFontPairs` that holds the match's pair → `applied:false`;
  - `fingerprintOf` is the same with and without the markers.
- [ ] **Step 2–4:** run `pnpm --filter @brotasites/engine test font-match` (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** "Mark smart-logo directions and apply the logo's font match".

### Task 5: The `logo_style` AI task and its plumbing

**Files:**
- Create: `packages/ai/src/logo-style.ts`, following `classify.ts`:
  - `LOGO_STYLE_PROMPT_VERSION = "logo-style-2026-12-12.1"`;
  - `logoStyleAnswerSchema`, `logoStyleSystem`, `logoStylePrompt()`;
  - `resolveLogoStyle(answer): FontMatch | null`;
  - `simulatedLogoStyle()`.
- Modify:
  - `packages/ai/src/model.ts`: `AiTask` gets `"logo-style"`; `MODEL_TASKS` gets `"logo_style"`;
  - `packages/ai/src/director.ts`: `ask` gets an optional trailing `images?: ModelImage[]`, passed to `complete`; new `logoStyle()`;
  - `packages/ai/src/simulated.ts`: payload `{task:"logo-style"}`;
  - `packages/ai/src/index.ts`;
  - `packages/ai/test/models.test.ts` (or wherever `MODEL_TASKS` is asserted);
  - `.env.example`: `# AI_MODEL_LOGO_STYLE=claude-haiku-5-5`;
  - `scripts/launch/requirements.mjs`: add `LOGO_STYLE` next to `CRITIC_FIRST`;
  - `apps/platform/src/lib/admin/ai-costs.ts`: `logo_style: "Estilo da logo"`.
- Create: `supabase/migrations/20261221000000_logo_style_task.sql`. It drops and re-adds `ai_calls_task_check` with the list from `20261217000000_ai_measurement.sql` plus `'logo_style'`.
- Test: `packages/ai/test/logo-style.test.ts`

**Interfaces:**
- Answer schema:
  ```ts
  { hasText: boolean; letters: { class: "serif"|"sans"|"slab"|"script"|"condensed"|"display"; weight: "light"|"regular"|"bold"|"black"; uppercase: boolean };
    fontId: z.enum(<heading font ids of FONT_PAIRS, deduped>); confidence: number(0..1); reason: string(1..200) }
  ```
- `LETTER_FITS`:
  - serif → [serif];
  - slab → [serif];
  - sans → [sans, rounded];
  - condensed → [sans];
  - script → [handwritten];
  - display → [serif, sans, rounded, handwritten].
- A font whose category is outside the letters' list gets confidence 0.
- Produces: `AiDirector.logoStyle(request: { png: string; hash: string } & Caller): Promise<FontMatch | null>`.
  - Cached by `cacheKey({task:"logo-style", model, prompt: version, hash})`.
  - Admitted through the guard (`admitted("logo-style")`).
  - Retries once.
  - Never throws: on any error it emits `fallback` and returns null.
  - `maxTokens` 400.
  - The image goes in as `{mediaType:"image/png", data: png}`.
- [ ] **Step 1: Failing tests:**
  - `resolveLogoStyle` keeps a fitting answer;
  - it zeroes "script" + a sans font;
  - the schema refuses an unknown `fontId`;
  - `logoStyle` with the simulated client returns confidence 0.3 and logs one call with task `logo_style`;
  - a second call with the same hash is a cache hit (0 new calls);
  - a client that throws → null;
  - `MODEL_TASKS` contains `logo_style`;
  - the Custos label exists (platform test of `ai-costs`).
- [ ] **Step 2–4:** run the tests (FAIL), implement, run (PASS). Check `requirements.mjs` with `pnpm -s test:scripts`.
- [ ] **Step 5: Commit** "Add the logo_style vision task".

### Task 6: Pipeline wiring

**Files:**
- Modify: `apps/jobs/src/pipeline.ts`
- Create: `apps/jobs/src/logo-brand.ts`
- Test: `apps/jobs/test/pipeline.test.ts`, `apps/jobs/test/logo-brand.test.ts`

**Interfaces:**
- Consumes: `finishDirections`, `AiDirector.logoStyle`, `logoHeader`, `workspace.logoEvidence.facts`, `workspace.logoPng`.
- Produces: `withSmartLogo(config: SiteConfig13, features: DesignFeatures, facts: LogoFacts | undefined): SiteConfig13`.
  - It writes `brand.logo = {facts, header: logoHeader(facts, effective palette)}` only when `features.smartLogo === true`, the config is 1.3, the mark style is "logo" and facts exist.
  - It copies `features.fontMatch` into `brand.fontMatch`.
  - The palette is `{...identity.palette, ...overrides.colors}`.
- `runDirections`:
  - after `generateDirections`, it calls `logoStyle` only when the site has a logo with `logoPng`;
  - then `finishDirections(result.directions, match, avoidFontPairs)`;
  - `avoidFontPairs` holds the pairs of earlier rounds when the feedback reasons include the "Outras fontes" reason (reuse the engine's existing `avoidFor`, exported if it is not already);
  - each direction preview config goes through `withSmartLogo` before the build, so the screenshots show it.
- `runBuild`: `withSmartLogo` runs on `form` after the overrides are applied (Review Focus 4).
- [ ] **Step 1: Failing tests:**
  - a direction without `smartLogo` → no `brand.logo` and no `fontMatch` (Review Focus 3);
  - a marked direction with facts → `brand.logo.header` equals `logoHeader(facts, palette)`;
  - an override of the primary → the header is derived from the overridden palette;
  - `runDirections` with a logo saves directions with `features.smartLogo`;
  - without a logo, no `logo_style` call is made.
- [ ] **Step 2–4:** run `pnpm --filter @brotasites/jobs test pipeline logo-brand` (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** "Store the logo header and font match for new directions".

### Task 7: Templates (header, phone menu, footer, sizes)

**Files:**
- Modify:
  - `packages/templates/src/v12/lib/theme.ts`: `ThemeOptions.logo?: LogoHeaderDecision`;
  - `logoBrand(config)` reads `brand.logo?.header`;
  - when set, the theme CSS adds a `.logo-header{--bg;--fg;--fg-muted;--button-bg;--button-fg}` rule, and `.mark-plate{background:<plate>}` when there is a plate.
- Modify:
  - `v12/components/Mark.astro`: props `shape?: "wide"|"square"|"regular"`, `plate?: boolean`, `showName?: boolean`;
  - classes `mark-logo-{shape}`; a wrapper `.mark-plate` when `plate`;
  - the name is shown beside the logo when `showName` (`hasText === false`);
  - `alt={name}` kept; `height` attribute by shape: 40/48/44 small, 80/96/88 large.
- Modify: `v13/Nav.astro` adds class `logo-header` to the header when `brand.logo` is set. The `.nav-menu` panel uses the header vars.
- Modify: `v12/components/Footer.astro`. When `brand.logo` is set and the footer background (resolved tone) gives the main color under 4.5:1, wrap the mark in `.mark-tile` with the header background.
- Modify:
  - the callers of `resolveTheme` (`v13/Home.astro`, `v13/SubPage.astro`) pass `logo: logoBrand(config)`;
  - the site CSS gets the size rules: wide `height:40px;max-width:min(220px,52vw)`; square 48px; regular 44px; footer ×2; `width:auto;object-fit:contain`; plate `padding:6px;border-radius:var(--radius-md)`.
- Test: `packages/templates/test/logo-theme.test.ts` (unit, `resolveTheme`), `packages/generator/test/smart-logo-build.test.ts` (builds a fixture 1.3 site and greps the HTML/CSS).
- [ ] **Step 1: Failing tests:**
  - `resolveTheme` without `logo` → CSS identical to before (snapshot of the length and the absence of `.logo-header`);
  - with a solid #000000 decision → the CSS contains `.logo-header{--bg:#000000`;
  - the built fixture's header has class `logo-header` and the `<img>` has class `mark-logo-wide` and the alt equal to the name;
  - the complex fixture renders `.mark-plate`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS). Also run `pnpm --filter @brotasites/templates typecheck` alone.
- [ ] **Step 5: Commit** "Render the header, menu and footer from the logo decision".

### Task 8: Reviewer `logo-header` check and fix

**Files:**
- Modify:
  - `packages/reviewer/src/findings.ts`: `Fix` gets `{ type: "logo-header" }`;
  - `packages/reviewer/src/config-checks.ts`: the check;
  - `packages/reviewer/src/review.ts`: the `applyFixes` branch re-derives `brand.logo.header`;
  - `packages/reviewer/src/gates.ts`: if gates list blocking checks, add `logo-header`;
  - `apps/jobs/src/cascade.ts`: if it switches on fix types.
- Test: `packages/reviewer/test/logo-header.test.ts`, `apps/jobs/test/cascade.test.ts`

**Interfaces:**
- Finding: `{check:"logo-header", severity:"high", where:"page", message:"Logo com contraste ruim no cabeçalho.", fix:{type:"logo-header"}}`.
- It fires on a 1.3 config with `brand.logo` when any of these holds:
  - the stored header ≠ `logoHeader(facts, effective palette)`;
  - the kind is `complex` and there is no plate;
  - `!logoReads(stored header, facts)`.
- [ ] **Step 1: Failing tests:**
  - a tampered header (#FFFFFF stored for a white logo) → the finding;
  - the fix makes the check pass;
  - a config without `brand.logo` → no finding;
  - a 1.2 config → no finding;
  - the cascade repairs it without an incident.
- [ ] **Step 2–4:** run `pnpm --filter @brotasites/reviewer test logo-header` and the jobs cascade test (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** "Block a logo that does not read on its header".

### Task 9: Docs, taste baseline, screenshots, full verification

**Files:**
- `docs/art-direction.md`: a "Logo" section with the rules and sizes;
- `docs/ai-and-reviewer.md`: the `logo_style` task, the check and the cost "to verify";
- `docs/schema-1.3.md`: `brand.logo` and `brand.fontMatch`;
- `docs/ai-evals/`: the baseline, if it is updated.

- [ ] Run the full check: `pnpm -s lint && pnpm -s turbo run typecheck test build --continue --concurrency=2 && pnpm -s test:scripts`. Expected: all pass. A templates typecheck failure only under concurrency is the known one; re-run it alone and expect 0 errors.
- [ ] Taste regression with `PW_CHROMIUM=/opt/pw-browsers/chromium`. If the look changed on purpose, use `--update` and explain it in the PR.
- [ ] Screenshots (temporary Playwright script, scratchpad output, not committed): the 9 synthetic logos, desktop 1280 and phone 390, menu open on the phone, clean console.
- [ ] Commit "Document the smart logo".

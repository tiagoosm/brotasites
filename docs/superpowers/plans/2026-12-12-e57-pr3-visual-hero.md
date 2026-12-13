# E57 PR 3: Visual Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** New 1.3 sites get a hero that is mostly image or art, with at most 7 words / 48 characters of title, one 100-character sentence of subtitle, one button and up to 3 fact tags, enforced from the AI to the reviewer.

**Architecture:** One rules module in the schema (`heroTextIssues`, `shortenHero`) used by the 1.3 schema (behind the `design.heroText: "compact"` marker that `formToSiteConfig13` writes), the AI copy, the engine's fallback text and the reviewer. Templates draw the compact layout only when the marker is present, so stored configs without it render as before. Two browser checks measure the result on the `.hero-compact` section.

**Tech Stack:** TypeScript, Zod 4, Astro, Vitest, Playwright (reviewer browser checks).

**Spec:** `docs/superpowers/specs/2026-12-12-e57-pr3-visual-hero-design.md`

## Global Constraints

- Limits: title at most 7 words and 48 characters; subtitle at most 100 characters, one sentence; at most 3 tags; one main button plus an optional secondary link; no paragraphs or lists in the hero.
- The new rules and the new look apply only to configs with `design.heroText === "compact"`; 1.2 configs and stored 1.3 configs without it parse and render exactly as before.
- Text area under 45% of the hero's height at 1280 px; at 360 px the main button's bottom within 740 px of the page top.
- Tags only from facts the client gave (city or neighborhood, founded year, opening hours); the AI never writes them.
- A compact hero without a photo never uses `.gradient-bg`.
- No real AI, Cloudflare, Stripe or email calls in tests. No gate weakened. Product copy in pt-BR, code and docs in English.
- New fields only in schema 1.3 and optional; direction ids unchanged.

## Review Focus

- A business name of more than 7 words or 48 characters (the form's fallback hero title): the 1.3 config must still build. Test in Task 1.
- A subtitle with an abbreviation or a number with a period ("R. das Flores", "R$ 12.50"): not two sentences. Test in Task 1.
- A title made of one very long word, or a subtitle with no space before 100 characters: `shortenHero` must still return text within the limits, never empty. Test in Task 1.
- A hero text field the client edited by hand (`ai.userEditedFields`): the repair must not rewrite it. Test in Task 3.
- A compact hero with no tags at all (no city, no year, no hours): the template must not leave an empty tag line. Test in Task 5.

---

### Task 1: Hero rules and the schema 1.3 marker

**Files:**
- Create: `packages/schema/src/v1.3/hero.ts`
- Modify: `packages/schema/src/v1.3/index.ts`, `packages/schema/src/v1.3/site-config.ts`, `packages/schema/src/v1.3/form13.ts`, `docs/site-config.schema.v13.json` (regenerate), `docs/schema-1.3.md`
- Test: `packages/schema/test/v1.3/hero.test.ts`, `packages/schema/test/v1.3/form13.test.ts`

**Interfaces:**
- Produces: `HERO_LIMITS: { titleWords: 7; titleChars: 48; subtitleChars: 100; tags: 3 }`; `type HeroTextIssue = "title-words" | "title-chars" | "subtitle-chars" | "subtitle-sentences"`; `heroTextIssues(text: { title: string; subtitle?: string }): HeroTextIssue[]`; `shortenHero<T extends { title: string; subtitle?: string }>(text: T): T`; `isCompactHero(config: { design: object }): boolean` (true when `design.heroText === "compact"`).

- [ ] **Step 1: Write the failing tests** (`hero.test.ts`)

```ts
it("accepts text within the limits", () => {
  expect(heroTextIssues({ title: "Pão quentinho todo dia", subtitle: "Fermentação natural no Centro." })).toEqual([]);
});
it("names each limit passed", () => {
  expect(heroTextIssues({ title: "um dois três quatro cinco seis sete oito", subtitle: "a".repeat(101) }))
    .toEqual(["title-words", "subtitle-chars"]);
  expect(heroTextIssues({ title: "x".repeat(49) })).toEqual(["title-chars"]);
  expect(heroTextIssues({ title: "Pão", subtitle: "Pães todo dia. Café também." })).toEqual(["subtitle-sentences"]);
});
it("does not count abbreviations or prices as sentence ends", () => {
  expect(heroTextIssues({ title: "Pão", subtitle: "Na R. das Flores, pão a R$ 12.50 o quilo." })).toEqual([]);
});
it("shortens to whole words without a dangling connector", () => {
  expect(shortenHero({ title: "Padaria e confeitaria artesanal do bairro de Santa Rita" }).title)
    .toBe("Padaria e confeitaria artesanal do bairro");
});
it("keeps the first sentence and ends it with a period", () => {
  const out = shortenHero({ title: "Pão", subtitle: `${"pães de fermentação natural ".repeat(5)}. Café.` });
  expect(heroTextIssues(out)).toEqual([]);
  expect(out.subtitle).toMatch(/[^,\s]\.$/);
});
it("never returns an empty title", () => {
  expect(shortenHero({ title: "x".repeat(70) }).title.length).toBeGreaterThan(0);
  expect(heroTextIssues(shortenHero({ title: "x".repeat(70) }))).toEqual([]);
});
it("returns text that already passes unchanged", () => {
  const text = { title: "Pão quentinho", subtitle: "No Centro." };
  expect(shortenHero(text)).toEqual(text);
});
```

In `form13.test.ts`: `formToSiteConfig13` writes `design.heroText: "compact"`; a draft whose business name has 10 words still gives a config that `siteConfig13Schema` accepts; a 1.3 config without the marker and with an 80-character title still parses; with the marker it fails with an issue at `sections.0.content.title` reading "O título do topo passa de 7 palavras.".

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm --filter @brotasites/schema exec vitest run test/v1.3/hero.test.ts test/v1.3/form13.test.ts`
Expected: FAIL, `heroTextIssues` not exported.

- [ ] **Step 3: Implement** `hero.ts` with the signatures above. Sentence ends: `[.!?…]` followed by whitespace and an uppercase letter or digit, not after a known abbreviation (`R`, `Av`, `Dr`, `Dra`, `Sr`, `Sra`, `n`, `nº`) or a one-letter word. Dropped trailing words: de, da, do, das, dos, e, com, para, a, o, as, os, em, no, na, por, ao. A word longer than the character limit is cut at the limit. Messages (pt-BR) for the superRefine: "O título do topo passa de 7 palavras.", "O título do topo passa de 48 caracteres.", "A frase do topo passa de 100 caracteres.", "A frase do topo deve ser uma frase só.". In `site-config.ts` extend `design` with `heroText: z.literal("compact").optional()` and add the check to the 1.3 superRefine (path to the hero's index in `sections`). In `form13.ts` set the marker and pass the hero's title and subtitle through `shortenHero`.

- [ ] **Step 4: Run the package tests, regenerate the JSON Schema** (`pnpm --filter @brotasites/schema json-schema`), update `docs/schema-1.3.md` (the marker and the limits).

Run: `pnpm --filter @brotasites/schema test && pnpm --filter @brotasites/schema typecheck`
Expected: all pass.

- [ ] **Step 5: Commit** "Add the compact hero rules to schema 1.3"

### Task 2: AI copy writes to the limits

**Files:**
- Modify: `packages/ai/src/copy.ts`, `packages/ai/src/style.ts`, `packages/ai/src/director.ts`, `packages/ai/src/draft.ts`, `packages/ai/src/prompts.ts` (`COPY_PROMPT_VERSION`), `packages/ai/playbooks/common.md` (rules, version 4)
- Test: `packages/ai/test/copy-pages.test.ts` (or a new `copy-hero.test.ts`), `packages/ai/test/director.test.ts`

**Interfaces:**
- Consumes: `heroTextIssues`, `shortenHero`, `isCompactHero` (Task 1).
- Produces: `checkStyle(fields, banned, specifics, heroFields, options?: { compactHero?: boolean })` with the new `StyleIssue.kind` `"long-hero"`.

- [ ] **Step 1: Write the failing tests**: `copySchema(compactConfig)` rejects a hero title of 49 characters and one of 8 words, and a subtitle of 101 characters; `copySchema(configWithoutMarker)` still accepts 80/200. `checkStyle(..., { compactHero: true })` returns a `long-hero` issue for a two-sentence subtitle. With the simulated provider, `writeCopy` on a compact 1.3 config returns a config whose hero passes `heroTextIssues`. The engine fallback text (`draft.ts`) for a compact config passes it too.
- [ ] **Step 2: Run them to see them fail.** `pnpm --filter @brotasites/ai exec vitest run test/copy-hero.test.ts`
- [ ] **Step 3: Implement.** `copySchema` uses `line(48).refine(words <= 7)` and `text(100)` for compact configs. `director.ts` passes `{ compactHero: isCompactHero(config) }` to `checkStyle` and maps `long-hero` to the problem "the hero passes its limits: at most 7 words and 48 characters in the title, one sentence of at most 100 characters in the subtitle". `draft.ts` applies `shortenHero` for compact configs. Add the limits to `common.md` (hero section) and bump its version; bump `COPY_PROMPT_VERSION`.
- [ ] **Step 4: Run** `pnpm --filter @brotasites/ai test && pnpm --filter @brotasites/ai typecheck`. Expected: pass (update the playbook version snapshot if one exists).
- [ ] **Step 5: Commit** "Write the hero copy to the compact limits"

### Task 3: Reviewer config check and repair

**Files:**
- Modify: `packages/reviewer/src/findings.ts` (`Fix` adds `{ type: "hero-text" }`), `packages/reviewer/src/config-checks.ts`, `packages/reviewer/src/review.ts`
- Test: `packages/reviewer/test/hero-text.test.ts`

- [ ] **Step 1: Write the failing tests**: a compact config with a 10-word title gives `{ check: "hero-text", severity: "high", where: "hero", fix: { type: "hero-text" } }` with message "Texto do topo passa do limite (título com mais de 7 palavras)."; the same text without the marker gives no finding; `applyFixes` with that finding returns a config whose hero passes `heroTextIssues` and the fix line "texto do topo encurtado"; when `sections.hero.content.title` is in `ai.userEditedFields` the title is left as it is.

  Note: a compact config with long text fails `siteConfig13Schema`, so `checkConfig` must run `heroTextIssues` on the raw input before or alongside the parse; build the test configs with the marker added after parsing.
- [ ] **Step 2: Run them to see them fail.** `pnpm --filter @brotasites/reviewer exec vitest run test/hero-text.test.ts`
- [ ] **Step 3: Implement.** In `checkConfig`, when the parse fails only on hero-text issues, shorten and report the finding instead of a schema failure; when it passes, nothing to report. In `applyFixes`, a `hero-text` fix applies `shortenHero` to the fields not edited by hand, before the copy rewrite.
- [ ] **Step 4: Run** `pnpm --filter @brotasites/reviewer test`. Expected: pass.
- [ ] **Step 5: Commit** "Check and repair the hero text length in the reviewer"

### Task 4: Reviewer browser checks on the compact hero

**Files:**
- Modify: `packages/reviewer/src/browser-checks.ts` (`PageMetrics.heroTextRatio?: number`)
- Test: `packages/reviewer/test/e2e/hero-area.test.ts`

- [ ] **Step 1: Write the failing tests** with static pages, as in `closed-menu.test.ts`: a `<section id="abertura" class="hero-compact">` 600 px tall whose text block is 400 px gives `hero-text-area` (high, where "hero", message "Texto ocupa 67% da altura do topo (máximo 45%).") at 1280; with a 200 px text block, none; a page whose `.btn-primary` ends at 900 px gives `hero-first-screen` at 360 (message "O botão do topo fica fora da primeira tela do celular."); a section without `hero-compact` gives neither.
- [ ] **Step 2: Run them to see them fail.** `pnpm --filter @brotasites/reviewer exec vitest run test/e2e/hero-area.test.ts`
- [ ] **Step 3: Implement** `heroFindings(page, width)`: the text block is the union of the boxes of `h1`, `p`, `.hero-tags`, `.hero-actions` inside `#abertura.hero-compact` that are not inside `[aria-hidden=true]`; ratio checked at widths >= 1024; the first-screen check at widths <= 480 reads the first `.btn-primary` in the hero (bottom + scrollY <= 740). Record `heroTextRatio` in the metrics.
- [ ] **Step 4: Run** `pnpm --filter @brotasites/reviewer test`. Expected: pass.
- [ ] **Step 5: Commit** "Measure the compact hero's text area and first screen"

### Task 5: Tags and the no-photo art

**Files:**
- Modify: `packages/templates/src/v12/lib/hero.ts`
- Create: `packages/templates/src/v12/components/HeroArt.astro`, `packages/templates/src/v12/components/HeroText.astro`
- Test: `packages/templates/test/helpers.test.ts`

**Interfaces:**
- Produces: `heroTags(config: SiteConfig): string[]` (at most 3: district or city, "Desde <year>", the opening-hours summary, in that order, skipping missing ones); `compactHero(config): boolean`; `HeroText.astro` props `{ config, theme, content, parts, align?: "start" | "center" }` rendering tags (`<p class="hero-tags">` with spans, nothing when empty), the h1, the subtitle and `.hero-actions` (main `Button`, optional `secondary: { href, label }` link, the live open-status line); `HeroArt.astro` props `{ theme, seed, initial: string, tall?: boolean }`.

- [ ] **Step 1: Write the failing tests**: `heroTags` with district, year and hours gives 3 items; with none, `[]`; with a long hours summary it keeps it whole (no cut text); never more than 3.
- [ ] **Step 2: Run them to see them fail.** `pnpm --filter @brotasites/templates exec vitest run test/helpers.test.ts`
- [ ] **Step 3: Implement.** `HeroArt`: a panel with `background: var(--color-primary)`, `--fg: var(--color-on-primary)`, the identity's pattern (the `has-pattern` background), the ornament piece large, and the initial in the heading font at display size, all `aria-hidden`. CSS in the component; no inline styles (CSP).
- [ ] **Step 4: Run** `pnpm --filter @brotasites/templates test`. Expected: pass.
- [ ] **Step 5: Commit** "Add the hero tags, text block and art panel"

### Task 6: The seven variants in compact mode

**Files:**
- Modify: `packages/templates/src/v12/variants/Hero{Split,Poster,Fullbleed,Arch,Bento,Collage,Feast}.astro`
- Create: `packages/generator/test/compact-hero-build.test.ts`

- [ ] **Step 1: Write the failing test**: for each of the 7 variants, photo and no photo, build `packages/templates/e2e/fixture-v13` with `design.heroText: "compact"`, the variant set, a 7-word 48-character title and a 100-character subtitle, then run `checkInBrowser(dist, { widths: [360, 1280] })`. Expect no `hero-text-area`, `hero-first-screen`, `overflow` or `cut-off-text` finding in the hero; the hero HTML has `hero-compact`, no `<ul>`, no `gradient-bg`, at most 3 tags, one `.btn-primary`. Without the marker, the hero HTML has no `hero-compact` (old look kept).
- [ ] **Step 2: Run it to see it fail.** `pnpm --filter @brotasites/generator exec vitest run test/compact-hero-build.test.ts`
- [ ] **Step 3: Implement** each variant: when `compactHero(config)`, render `HeroText` and, without a photo, `HeroArt` instead of `.gradient-bg`; add `hero-compact` to the section; layout CSS under `.hero-compact`: the visual takes at least 55% of the width or the full band, the hero at most `min(88svh, 52rem)` tall, the text block at most 30rem wide; on phones the text first (fullbleed's image capped at 38svh). Bento drops its services list; feast keeps "Ver o que tem" as the secondary link and drops its other lines. The old markup stays for configs without the marker.
- [ ] **Step 4: Run** the test, `pnpm --filter @brotasites/templates typecheck` and the screenshot script (`hero-shots.mjs hero-after`, 14 cases at 1280 and 390, console clean).
- [ ] **Step 5: Commit** "Draw the seven heroes in compact mode"

### Task 7: Docs, taste baseline and full check

**Files:**
- Modify: `docs/art-direction.md` (hero section), `docs/ai-and-reviewer.md` (copy limits, `hero-text`, `hero-text-area`, `hero-first-screen`), the taste baseline (via `--update`)

- [ ] **Step 1: Update the docs.**
- [ ] **Step 2: Run the taste regression with `--update`** (`PW_CHROMIUM=/opt/pw-browsers/chromium pnpm --filter @brotasites/jobs taste-regression -- --update`) and note the before and after means.
- [ ] **Step 3: Full check:** `pnpm -s lint && pnpm -s turbo run typecheck test build --continue --concurrency=2 && pnpm -s test:scripts`. Expected: exit 0.
- [ ] **Step 4: Commit** "Document the compact hero and update the taste baseline"

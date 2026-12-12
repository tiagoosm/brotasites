# E57 PR 1: exact brand colors, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the client's chosen hex stays exact in all 3 directions, with contrast reached by moving neighbors, the usage recorded, shown on the choice screen and guarded by a reviewer check.

**Architecture:** an `exactBrand` path in `generatePalette` plus `fitAroundBrand` (catalog); the engine turns it on when the client chose colors; `brandColorUsage` (catalog) is written into 1.3 configs at build (jobs); the reviewer checks and repairs it; templates read two new optional tokens.

**Tech Stack:** TypeScript, Vitest, Zod, Astro, Next.js, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-e57-pr1-exact-colors-design.md`

## Global Constraints

- Direction ids `fiel-a-marca`, `evolucao`, `contraste` never change; labels become "Do seu jeito", "Um passo além", "Outro caminho".
- New config fields only in schema 1.3 and optional; 1.2 sites, approved and published sites unchanged.
- Brand hex compared and stored uppercase.
- No real AI, Stripe, Cloudflare or email in tests.
- Taste baseline updated with `--update` in this PR, with the reason in the PR body.

## Review Focus

- A 1-color pale yellow on a light-only personality (acolhedor): primary kept, `usage: "band"`, display word falls back to the text color.
- Pure black `#000000` as primary in a dark direction: the direction flips to light when the personality allows it, else band.
- Two chosen colors that are equal ignoring case: deduplicated, never two roles for the same hex.
- A 1.3 config approved from a pre-E57 direction (hue shifted): no `colorUsage`, the check does not fire.
- `repairColors` on a config with `colorUsage`: brand hex survives the repair.

---

### Task 1: exact palette in the catalog

**Files:** Modify `packages/catalog/src/palette.ts`, `packages/catalog/src/index.ts` (exports). Test `packages/catalog/test/exact-brand.test.ts`.

**Interfaces — Produces:**
- `PaletteOptions.exactBrand?: boolean`
- `fitAroundBrand(palette: Palette, brand: readonly string[], mode: PaletteMode): Palette`
- `BrandColorUsage = { colors: { hex: string; role: "primary"|"support"|"detail"; usage: "text"|"button"|"band"|"decorative" }[]; cvdMerge: boolean }`
- `brandColorUsage(brandColors: readonly string[], palette: Palette): BrandColorUsage`
- `isExactBrandPalette(brandColors: readonly string[], palette: Palette): boolean`
- `primaryTextColor(palette: Palette): string` (primary at 3:1 on background, else text)

- [ ] Write `exact-brand.test.ts`: a generated list of 100 color sets (neon, gray, pastel, near-white, near-black, 1/2/3 colors, CVD pairs red/green, `#FFE500`, `#000000`, Soldiers `["#6B1E1E","#111111","#F2C230"]`), each through every personality and mode: `primary === brand[0]`, `accent === brand[1]` when given, `contrastIssues(palette)` empty, background/surface/text chroma ≤ 0.012 + rounding (check `hexToOklch(x).c <= 0.02`), `brandColorUsage` lists every color once with the right role.
- [ ] Run `pnpm --filter @brotasites/catalog test`: fails (no `exactBrand`).
- [ ] Implement per the spec's `fitAroundBrand` order; `fixCvd` skipped in exact mode when the accent is a brand color; `isExactBrandPalette` compares uppercase.
- [ ] Run the catalog tests: pass. Commit "Keep the client's brand colors exact in the palette".

### Task 2: engine, labels and copy

**Files:** Modify `packages/engine/src/input.ts`, `directions.ts`, `compose.ts`, `packages/reviewer/src/calibration.ts` (pass `exactBrand`), `apps/platform/src/lib/sites.ts`, `site-dashboard.tsx` notes, `send-answers.tsx`, `content/faq.ts`, `components/site/stem/excerpts.tsx`, `packages/ai/src/director.ts`, `prompts.ts`, CLAUDE.md, docs. Test `packages/engine/test/exact-brand.test.ts`, existing e2e `my-sites.spec.ts`.

- [ ] Test: `drawDirections` for an input with `brandColors: ["#6B1E1E","#111111","#F2C230"]` gives 3 directions whose palette primary is `#6B1E1E` and accent `#111111`, with no warnings about distance for the 30 eval businesses given 1–3 colors; `effectiveBrandColors({brandColors:["#aa0000"], extractedBrandColors:["#00ff00"]})` is `["#AA0000"]`; with no chosen colors, `evolucao` still shifts the hue (old behavior).
- [ ] Run, see it fail; implement (`exactBrand: input.brandColors.length > 0`, hueShift 0 in exact mode); run, pass.
- [ ] Labels and copy to the new names; e2e expectations updated. Commit.

### Task 3: schema field and build record

**Files:** Modify `packages/schema/src/v1.3/site-config.ts` (`brand13Schema` with optional `colorUsage`), JSON schema regen, `docs/schema-1.3.md`, `apps/jobs/src/pipeline.ts`. Tests in `packages/schema` and `apps/jobs/test/pipeline.test.ts`.

- [ ] Test: a 1.3 config with `brand.colorUsage` parses; a 1.2 config with it fails (strict). Pipeline test: an approved exact direction writes `colorUsage`; a shifted one writes none.
- [ ] Implement; regen `pnpm --filter @brotasites/schema json-schema`; pass; commit.

### Task 4: templates tokens

**Files:** `packages/catalog/src/css.ts` (`--color-primary-text`, optional `--color-detail` from `Tokens.detail?`), `packages/templates/src/v12/lib/theme.ts` (pass detail for 1.3 with a 3rd color; surface tone ornament `var(--color-detail, var(--color-accent))`), `HeroArch.astro`, `HeroFeast.astro` (`--color-primary-text`).

- [ ] Test (catalog css): `--color-primary-text` equals primary for a palette at 3:1, the text color for `#FFE500` on white; no `--color-detail` without a detail color.
- [ ] Implement; templates build; commit.

### Task 5: reviewer check and repair

**Files:** `packages/reviewer/src/config-checks.ts`, `review.ts` (`repairColors`). Tests in `packages/reviewer/test`.

- [ ] Test: check id `brand-color`, message "Cor da marca alterada: ...", severity high, `fix: repair-colors`, only when `colorUsage` present; `repairColors` brings back the brand hex via `fitAroundBrand`.
- [ ] Implement; pass; commit.

### Task 6: "Suas cores" on the choice screen

**Files:** `site-dashboard.tsx` (DirectionCard gets the chosen colors from `site.draft.brand.brandColors`), e2e `my-sites.spec.ts`.

- [ ] e2e: with chosen colors, each card shows "Suas cores" with one named swatch per color (`aria-label` with the hex); a color whose usage is decorative shows "Usada só em detalhes, para o texto continuar legível." Without chosen colors the old swatch row stays.
- [ ] Implement; run e2e desktop and mobile; screenshots; commit.

### Task 7: verification

- [ ] Full check, `taste-regression --update`, docs (art-direction, ai-and-reviewer, CLAUDE.md), code review subagent, PR.

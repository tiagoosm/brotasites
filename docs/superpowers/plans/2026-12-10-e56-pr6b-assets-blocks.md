# E56 PR 6b: Generated Pieces and Composition by Blocks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** let the art director ask for an abstract SVG piece and arrange sections with blocks, with every output checked by code.

**Architecture:** the schema holds `identity.ornamentPiece` (parts validated by a path grammar) and `identity.layouts`; the catalog writes and sanitizes the SVG; the templates draw layouts through `layoutRecipe`; the AI adds `motif` and `layouts` to the composition, plus an `assets` task backed by an `AssetBank` (memory and Supabase); the admin panel retires pieces.

**Tech Stack:** TypeScript, zod v4, Astro, Vitest, Next.js, Supabase.

**Spec:** `docs/superpowers/specs/2026-12-10-e56-pr6b-assets-blocks-design.md`

## Global Constraints

- The AI never writes text inside a layout and never writes SVG markup: parts only.
- Paths: absolute `M L H V C S Q T A Z`, numbers in −10…110, arc radii ≤ 110, rotation ±360, flags 0/1; ≤ 12 parts, ≤ 1200 characters each, ≤ 400 commands; stroke width 0.5–6; dash ≤ 4 numbers.
- Written SVG ≤ 8 KB, only `svg` and `path`; no `url(`, `script`, `foreignObject`, `href`, `on*`, `&`.
- At most one new piece per round. Fingerprint: 16 hex of SHA-256 of the canonical parts.
- No real AI, Cloudflare, Stripe or e-mail calls in tests.

## Review Focus

1. A config with a malformed piece (from an old row or a bug) must fail validation, never render.
2. A layout whose columns exceed the items must draw as many columns as items.
3. The safety composition must drop layouts and pieces.
4. A retired fingerprint drawn again must be refused, not reactivated.
5. A layout for a section that is off the page must be refused by the engine.

---

### Task 1: Schema: piece, path grammar and layouts

**Files:** create `packages/schema/src/v1.2/svg-path.ts`; modify `site-config.ts`; tests in `packages/schema/test/v1.2/piece.test.ts`.

**Produces:** `pathIssues(d: string): string[]`, `motifs`, `type Motif`, `catalogMotifs`, `pieceSchema`, `type Piece`, `layoutSections`, `layoutArrangements: Record<LayoutSection, readonly string[]>`, `layoutSchema`, `type Layout`, `identity.ornamentPiece?`, `identity.layouts?`. Regenerate the JSON schemas.

- [ ] Tests: valid circle and spiral paths pass; relative commands, out-of-box numbers, bad flags, wrong arity and 401 commands fail; a layout with an arrangement its section lacks fails (Review Focus 1).
- [ ] Implement, run, commit.

### Task 2: Catalog: motifs on ornaments, writer and sanitizer

**Files:** `packages/catalog/src/ornaments.ts`, new `packages/catalog/src/svg.ts`; tests.

**Produces:** `ornamentMotifs: Record<string, Motif>`, `setHasMotif(setId, motif): boolean`, `pieceOrnament(piece): Ornament`, `sanitizeSvg(svg: string): string | null`.

- [ ] Tests: the sanitizer accepts `ornamentSvg` output and rejects `script`, `foreignObject`, `url(`, `href`, `onload`, entities and 8 KB+.
- [ ] Implement, run, commit.

### Task 3: Templates: layouts and the piece

**Files:** `packages/templates/src/blocks/recipes.ts` (`layoutRecipe`), `v12/Page.astro`, `v13/Home.astro`, `v12/components/Ornament.astro`; `packages/reviewer/src/compose.ts`; tests.

**Produces:** `layoutRecipe(section: Section, layout: Layout, ctx: RecipeContext): Recipe | null`.

- [ ] Tests: each arrangement builds the expected primitive; prices come only from the content; columns clamped (Review Focus 2); safety and other compositions drop layouts and the piece (Review Focus 3); a site with a piece writes an SVG with the piece's class.
- [ ] Implement, run, commit.

### Task 4: Engine checks

**Files:** `packages/engine/src/compose.ts`.

- [ ] Tests: a layout for a section off the page and a wrong arrangement are refused (Review Focus 5); layouts and piece pass into the identity.
- [ ] Implement `DirectionChoice.layouts?`, `motif?`, run, commit.

### Task 5: AI: motif, layouts, assets task and bank

**Files:** `packages/ai/src/composition.ts`, new `assets.ts`, `director.ts`, `prompts.ts`, `simulated.ts`, `model.ts`; tests.

**Produces:** `interface AssetBank { find(motif, personality): Promise<BankPiece | undefined>; isRetired(fingerprint): Promise<boolean>; add(piece: BankPiece): Promise<void> }`, `MemoryAssetBank`, `fingerprintOf(parts)`, `ASSETS_PROMPT_VERSION = "assets-2026-12-10.1"`, `ART_DIRECTOR_PROMPT_VERSION = "art-director-2026-12-10.3"`.

- [ ] Tests: a motif covered by the set generates nothing; a bank hit costs nothing; a new piece is metered as `assets`, stored and copied into the identity; an invalid piece twice leaves the direction without one; a retired fingerprint is refused (Review Focus 4); at most one generation per round.
- [ ] Implement, run, commit.

### Task 6: Bank in Supabase, jobs and admin

**Files:** `supabase/migrations/20261219000000_generated_assets.sql`, `apps/jobs/src/supabase-store.ts` (bank), `pipeline.ts` wiring, `apps/platform/src/app/api/admin/catalog/route.ts`, admin page; tests.

- [ ] Tests: the admin route lists pieces and retires/reactivates with an admin only; the migration enables RLS.
- [ ] Implement, run, commit.

### Task 7: Docs and variety

`docs/catalog-promotion.md`, `docs/blocks.md`, `docs/ai-and-reviewer.md`, `docs/art-direction.md`, `docs/schema-1.2.md`; variety report adds layouts and pieces from the simulated director; `docs/ai-evals/variety-2026-12-10.md`. Full verification, independent review, PR, merge, migration in production.

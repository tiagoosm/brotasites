# E56 PR 5a: Hybrid Multipage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Schema 1.3 with a deterministic page/anchor/hidden rule, one HTML file per page, a navbar, a sitemap only on the published host, and the reviewer checking every page.

**Architecture:** 1.3 = 1.2 + `pages` (new kinds only) + optional `navigation.style`. `planPages` decides each kind's mode from its content. Templates add a `[page]` route; 1.2 keeps its renderer untouched.

**Tech Stack:** zod v4, Astro 7, Vitest, Playwright, Cloudflare Worker (unit tests only).

**Spec:** `docs/superpowers/specs/2026-12-10-e56-pr5a-multipage-design.md`

## Global Constraints

- 1.2 configs render exactly as before (existing e2e snapshots must not change).
- No inline style/script; links only from `v12/lib/links.ts`; no URL in any config or composition.
- Product copy pt-BR; code English. Commits end with the session attribution lines.
- No real calls to Cloudflare, AI, Stripe or email in tests.

## Review Focus

- A 1.3 config whose every page kind is below its minimum: one page, no empty navbar.
- A page kind exactly at the threshold (7 items) vs one below (6): page vs anchor.
- A navbar link from a subpage to a home anchor (`/#faq`) resolves; the reviewer flags a missing one.
- `sitemap.xml` requested on the preview path or the export path: 404.
- A catalog item without WhatsApp: no order button, no broken link.

---

### Task 1: Schema 1.3 and the planner

**Files:** Create `packages/schema/src/v1.3/{pages.ts,site-config.ts,plan.ts,index.ts}`, tests `packages/schema/src/v1.3/*.test.ts`; Modify `packages/schema/package.json` (export `./v1.3`), `v1.2/taxonomy.ts` (`recommendedPages`).

**Produces:** `pageIds`, `PageId`, `pageSchema`, `siteConfig13Schema`, `SiteConfig13`, `parseAnySiteConfig(raw): {version:"1.2",config:SiteConfig12}|{version:"1.3",config:SiteConfig13}`, `planPages(config: SiteConfig13): PlannedPage[]` with `PlannedPage = {id: PageId, mode: "page"|"anchor"|"hidden", label: string}`, `pageRules` (measure/min/pageAt), `beforeAfterFamilies`.

- [ ] Tests: 1.2 example still parses; 1.3 example parses; unknown page id fails; duplicate page fails; `antes-depois` in `beauty` fails; catalog price >30 fails; planner: 6 items anchor, 7 page, 0 hidden, disabled hidden, contato always anchor, `inicio` always page, labels pt-BR.
- [ ] Implement; build schema; commit "Add schema 1.3 pages and the hybrid page rule".

### Task 2: Recipes and the order button

**Files:** Modify `packages/schema/src/blocks.ts` (`cartoes.items[].order?: boolean`), `templates/src/blocks/{recipes.ts,BlockNode.astro}`, `templates/src/v12/lib/links.ts` (`orderLink(business, itemName)`); tests `templates/test/blocks.test.ts`, `templates/test/v12.test.ts`.

**Produces:** `pageRecipe(page: Page13, config: SiteConfig13, ctx: RecipeContext): Recipe | null`.

- [ ] Tests: orderLink builds `https://wa.me/55…?text=Ol%C3%A1!%20Quero%20pedir%3A%20P%C3%A3o` and is null without WhatsApp; every new kind yields a valid composition; `precos` without photos uses `tabela-precos`; missing photos dropped.
- [ ] Implement; commit "Draw the new page kinds with block recipes and an order button".

### Task 3: Multipage templates

**Files:** Create `templates/src/pages/[page]/index.astro`, `templates/src/v13/{Home.astro,SubPage.astro,Head.astro,Nav.astro,nav.ts}`, `templates/src/pages/sitemap.xml.ts`; Modify `templates/src/lib/config.ts` (`loadAnyConfig` 1.3), `pages/index.astro`, `astro.config.ts` alias, `v12/components/Footer.astro` (optional site map prop), `robots.txt.ts`; fixture `templates/e2e/fixture-v13/`; docs example `docs/site-config.example.v13.json`.

- [ ] Unit tests (`templates/test/v13.test.ts`): nav items from plan; hrefs `/id/` vs `#id` vs `/#id`; jsonld per page.
- [ ] e2e `templates/e2e/v13.spec.ts` (desktop + 320): every planned page exists; navbar links resolve; hamburger opens with keyboard, Escape closes; axe on each page; no `[style]`; order button href; sitemap lists every page.
- [ ] Commit "Build one page per planned kind with a generated navbar and site map".

### Task 4: Reviewer, Worker and generator

**Files:** Modify `reviewer/src/html-checks.ts` (all html files), `reviewer/src/review.ts`/`browser-checks.ts` (visit pages, cap 8), `generator/src/validate.ts` (accept 1.3), `apps/sites-worker/src/index.ts` (sitemap gate); tests in each package.

- [x] Tests: broken subpage link flagged on `sobre/index.html`; `/#x` checked against home ids; worker: sitemap 200 published, 404 preview and the testing address; zip and R2 upload contain subpages. `robots.txt` of a 1.3 site names its sitemap.
- Found while building: `generator/src/validate.ts` validates only 1.1 (the old CLI path); the jobs build through `buildStaticSite`, which reads 1.2 and 1.3 through the templates' `loadAnyConfig`, so it needs no change. The reviewer's config checks and copy gates still read 1.2: pages' content reaches them with the form in 5b.
- [x] Commit "Review every page and serve the sitemap only on the published site".

### Task 5: Docs, JSON Schema, verification

**Files:** `docs/schema-1.3.md`, `docs/site-config.schema.v13.json` (generated), `docs/hosting.md`, `docs/blocks.md`, `CLAUDE.md` reference.

- [ ] Full verification; screenshots desktop/mobile of home + 2 subpages; independent review; PR.

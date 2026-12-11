# E56 PR 5b: pages in the form Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The form turns pages on, the jobs build 1.3, the AI writes per-page titles and intros, the dashboard shows page tips.

**Architecture:** Carry `AnySiteConfig` (1.2 | 1.3) end to end; `formToSiteConfig13` wraps the 1.2 builder and adds `pages`; `pageTips` reads the hybrid rule.

**Tech Stack:** TypeScript, zod 4, Vitest, Next.js, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-e56-pr5b-pages-form-design.md`

## Global Constraints

- Product copy pt-BR, code and docs English. No price, number, brand, schedule or history from the AI.
- No real AI, Cloudflare, Stripe or email call in tests. No migration.
- Stored 1.2 configs keep parsing and building.

## Review Focus

- A draft with a page on and too few items: the config still parses (page off), the form still sends.
- A 1.2 config stored before this PR: review, publish and release still work.
- A client edit to a page title (`ai.userEditedFields` has `pages.cardapio.content.title`): copy never overwrites it.
- A psychology site: no testimonials, no before-and-after outside its families.
- Photos tagged for portfolio or before-and-after never show twice (not in the gallery too).

---

### Task 1: Schema

**Files:** `packages/schema/src/v1.2/form.ts`, `packages/schema/src/v1.3/site-config.ts`, `packages/schema/src/v1.3/form13.ts` (new), tests in `packages/schema/test/v1.3/form13.test.ts`.

**Produces:** `AnySiteConfig`, `safeParseAnySiteConfig(input)`, `FormPageId`, `formPageIds`, `pagesOf(draft)`, `formToSiteConfig13(draft, options): SiteConfig13Input`, `pageTips(draft, options?): string[]`.

- [ ] Tests: recommended pages default per family; catalog items reach `pages`; page under minimum is disabled and the config parses; portfolio/antes/depois photos leave the gallery; `pageTips` returns "Adicione mais 3 fotos para ganhar a página Galeria." for 6 gallery photos; the 1.2 example parses through `safeParseAnySiteConfig`.
- [ ] Implement, run `pnpm --filter @brotasites/schema test`, commit.

### Task 2: AI copy per page

**Files:** `packages/ai/src/copy.ts`, `simulated.ts`, `director.ts`, `evals/*`, `playbooks/common.md`, `playbooks.ts`; tests in `packages/ai/test/copy.test.ts`.

- [ ] Tests: `copySchema` has `pages.cardapio` for a 1.3 config with a menu; `applyCopy` writes `pages.cardapio.content.intro` and keeps an edited title; `sourceTexts` contains a menu item name; 1.2 configs unchanged.
- [ ] Implement, run ai tests, commit.

### Task 3: Reviewer and jobs on AnySiteConfig

**Files:** reviewer `config-checks.ts`, `review.ts`, `gates.ts`, `agent.ts`, `compliance.ts`, `compose.ts`; jobs `pipeline.ts`, `cascade.ts`, `store.ts`, `supabase-store.ts`, `workspace.ts`.

- [ ] Tests: `checkConfig` accepts a 1.3 config and keeps `pages`; `checkGates` flags a forbidden promise inside a page intro; the build job stores a 1.3 config with pages (pipeline test).
- [ ] Implement, run reviewer and jobs tests, commit.

### Task 4: Platform

**Files:** `components/steps/sections-step.tsx`, `content-step.tsx`, `page-content.tsx` (new), `site-dashboard.tsx`, `lib/dashboard.ts`.

- [ ] Pages step with recommended pages on, "Mais páginas", "Na página inicial"; content cards per page; tips on the site page; "Páginas" in the edit links.
- [ ] Unit tests where logic lives, e2e of the form path, screenshots desktop and 360px, UX laws review.

### Task 5: Docs and verification

- [ ] CLAUDE.md (multipage, editing rule), `docs/form-flow.md`, `docs/product.md`, `docs/ai-and-reviewer.md`, `docs/schema-1.3.md`.
- [ ] lint, typecheck, test, build, e2e; independent review; PR.

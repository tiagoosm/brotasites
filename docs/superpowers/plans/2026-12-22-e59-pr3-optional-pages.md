# E59 PR 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** One optional badge that matches the validation, and a pages step that only offers what fits the category.

**Architecture:** A page matrix in `packages/schema` read by `pagesOf`, `sectionsOf` and the step 3 screen. An `optional` prop in the shared fields.

**Tech Stack:** TypeScript, Zod, Next.js, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-e59-pr3-optional-pages-design.md`

## Global Constraints

- Copy in pt-BR, no em dashes. Nothing is deleted from a draft. No new dependency.

## Review Focus

- A client who empties the only item of a hidden page while typing keeps the card.
- Switching another page never drops a hidden page that has content.
- A draft without a category still opens step 3.
- Changing the category keeps the pages that have content.
- A category in two exception rules, or an unknown id in a rule.

### Task 1: matrix (`packages/schema/src/v1.2/page-matrix.ts`, test `packages/schema/test/v1.2/page-matrix.test.ts`)

- [ ] Tests: academia, restaurante, roupas; every category id exists and appears once; before and after only in its families; `antes-depois` never in beauty or health.
- [ ] `pageChoicesFor(categoryId?: string): { recommended: PageChoiceId[]; more: PageChoiceId[] }`

### Task 2: drafts (`packages/schema/src/v1.2/form.ts`)

- [ ] Tests: hidden page with content stays, without content is off, blank row counts as content, defaults, sections kept.
- [ ] `pageHasContent(draft, id): boolean`, `pageChoicesOf(draft)`, `offerMissing(draft): boolean`; `pagesOf` and `sectionsOf` read the matrix.

### Task 3: badge (`fields.tsx`, `step-form.tsx`, `step-header.tsx`, the steps)

- [ ] Test `apps/platform/src/components/steps/optional.test.ts`: renders steps 1, 2, 4 and 5 and, for each label and block, compares the badge with the schema's answer when that answer is blank. A label the test does not know fails.
- [ ] `optional?: boolean` on `TextField`, `SectionCard`, `ChoiceGroup`; `OptionalBadge`.

### Task 4: step 3 screen (`sections-step.tsx`, `e2e/steps.spec.ts`)

- [ ] e2e: three groups, academia without Cardápio, a hidden page with content still listed.

### Task 5: docs (`form-flow.md`, `ux-laws.md` review), browser check at 360 and 1280 px, code review, PR with the matrix.

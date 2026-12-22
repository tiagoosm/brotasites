# Item Photos and Photo Places Implementation Plan

> **For agentic workers:** executed inline (superpowers:executing-plans), test first.

**Goal:** optional photos per item and general photos arranged by place.

**Architecture:** `photo-places.ts` (schema) holds the pure rules, read by the config builder and by the form. Templates draw item images; jobs keep them out of the engine's evidence.

**Spec:** `docs/superpowers/specs/2026-12-22-e59-pr4-item-photos-design.md`

## Global Constraints

- 12 general photos, 24 item photos. No photo in Preços, brands, questions, testimonials.
- Sites without item photos and drafts without `photosPlaced` build exactly as before.
- UI in pt-BR; no new dependency; no real call to any provider in tests.

## Review Focus

- An upload that ends after the client typed elsewhere must not undo the typing.
- Removing one photo of a pair must not shuffle the other pairs.
- A draft whose only photo is tagged "Sobre" shows it as the hero until it is placed.
- An item row removed with its photo removes the file.
- A minor or a person without consent never reaches the site.

## Tasks

- [ ] 1. `placePhotos`, `movePhoto`, `listPhotos`, `itemPhotos` in `packages/schema/src/v1.2/photo-places.ts`; `photo` in the answers; builder and `form13` use them. Test: `test/v1.2/photo-places.test.ts`.
- [ ] 2. Jobs: item photos out of evidence and photo quality. Test: `apps/jobs/test/pipeline.test.ts`.
- [ ] 3. Templates: cards, services list and menu. Tests: `blocks.test.ts`, `pages.test.ts`, a real build in the reviewer's e2e.
- [ ] 4. Form: `photos-card.tsx`, `item-photo.tsx`; admin and summary counts. Tests: `optional.test.ts`, `e2e/photos.spec.ts`.
- [ ] 5. Limits, docs, cost measured on a real build, screenshots, review, PR.

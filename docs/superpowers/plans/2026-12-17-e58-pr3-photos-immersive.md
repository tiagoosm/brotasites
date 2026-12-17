# E58 PR 3: rectangular photos and the immersive hero — implementation plan

> Executed inline (native) in the session that wrote it; one whole-branch review at the end.

**Goal:** new directions never draw arched, round or tilted photos, and about 1 in 4 or 5 eligible directions get an immersive hero whose text stays legible over any photo.

**Spec:** `docs/superpowers/specs/2026-12-17-e58-pr3-photos-immersive-design.md`

## Global constraints

- A published or approved site never changes: identities are stored per direction; retired variants still render.
- No client photo downloaded or committed; tests use synthetic photos made in code.
- No inline `style` on client sites (CSP): scrim and focus go through the site stylesheet.
- Text over the photo at 4.5:1 or more on the rendered page, measured, blocking.

## Review focus

1. A stored direction with `hero-arch` or polaroids rebuilds exactly as before.
2. A photo with no usable measure (frame missing) still gets a safe scrim or falls back to fullbleed.
3. A dark theme: the scrim blends toward a dark background, the text is light.
4. A portrait photo or a logo that needs a light background never draws the immersive hero.
5. The phone: the button stays on the first screen.

## Tasks

1. **Catalog retirement** (`packages/catalog`): `Variant.retired`, `ROUND_OR_TILTED`, picks rebalanced; test: 200 drawn directions contain none (`packages/engine/test/rect-photos.test.ts`).
2. **Photo measures** (`packages/generator`): `photoFrame(data) -> {focus, luminance}`; `SYNTHETIC_PHOTOS`; tests in `test/photo-frame.test.ts`.
3. **Schema** (`packages/schema/src/v1.3/hero-photo.ts`): `scrimFor`, `immersivePhotoOf`, `design.heroPhoto`; tests in `test/v1.3/hero-photo.test.ts`.
4. **Draw** (`packages/catalog`, `packages/engine`): `hero-immersive` with `onlyWhen: "immersive"`, `IMMERSIVE_SHARE` 0.22, `immersiveEligible`; tests in `packages/engine/test/immersive.test.ts`.
5. **Build** (`apps/jobs`): `withImmersive`, `logoNeedsLight`, hero photo facts in the engine input; tests in `apps/jobs/test/immersive.test.ts`.
6. **Templates**: `HeroImmersive.astro`, the `immersive` layout of `HeroCompact.astro`, `heroPhotoCss`.
7. **Reviewer**: `hero-scrim-contrast` (`measureScrim`, `scrimFindings`); unit test `test/scrim.test.ts`, browser test `test/e2e/immersive-build.test.ts` (6 photos x 2 themes, plus a forced weak scrim that must be caught).
8. **Measures and docs**: phone LCP immersive vs fullbleed; `docs/schema-1.3.md`, `docs/art-direction.md`, `docs/ai-and-reviewer.md`.

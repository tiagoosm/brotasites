# E58 PR 3: rectangular photos and the immersive hero (design)

Owner's standing rule: proceed without asking; calls are recorded here.

## Intent

The owner dislikes photos cut into arches and circles or printed crooked (polaroid, stamp,
tilt). New directions show every client photo as a plain rectangle (with the shape's own radius).
And a strong wide photo deserves a hero that is the photo: a new `immersive` hero, the photo
across the whole band, a gradient in the theme's color and the name over it.

Published sites never change: old identities keep what they drew and every old id still renders.

## 3a. Rectangular photos

- `packages/catalog`: `Variant` gets `retired?: true`; retired variants still render but are
  never drawn. `hero-arch` and `galeria-polaroids` (photos rotated) are retired.
- The image treatments `arch-mask`, `circle-mask`, `polaroid`, `stamp` and `tilt` leave every
  personality's `imageTreatments` draw list (`grammar.ts`); their CSS stays, so old sites render.
  A personality whose list empties falls back to `none` (already the rule).
- The engine's `variantsFor` drops retired variants, so the drawing, the recommended
  compositions and the art director's validation all leave them out.
- Test: 200 drawn directions across families, personalities and photo levels contain none of
  them (`ROUND_OR_TILTED` exported from the catalog for the test and the docs).

## 3b. Immersive hero

- New hero variant `hero-immersive` (catalog: every family in `IMMERSIVE_FAMILIES` = food,
  beauty, events-creative, automotive, home-services, education, health, retail; every
  personality; `required` photo, `goodPhoto`). Weight: drawn only when eligible, then with
  probability `IMMERSIVE_SHARE = 0.22` (about 1 in 4 or 5) before the normal draw.
- Eligible (engine input `heroPhoto`, from the job's workspace): the hero photo is strong
  (>= 1200 px long side) and `landscape` or `square`; the family is in the list; and the logo
  does not need a light background (`logoNeedsLight`: a logo whose content tone is dark on a
  transparent or light background). Without a photo fact the variant is never drawn.
- Measured facts (generator `cleanImage`, images only): `focus` from sharp's `attention`
  strategy (x, y in percent of the frame) and `luminance` of the photo's bottom 55 % on a 64 px
  copy: min and max relative luminance. Stored per asset id in the workspace.
- Build (`apps/jobs`, like `name-hero.ts`): for an identity with `hero-immersive`, write
  `design.heroPhoto = { focus: "x% y%", scrim: a }` (schema 1.3, optional). `a` is the smallest
  alpha in steps of 0.05 (0.45..0.95) such that the theme's text over `a*bg + (1-a)*p` keeps
  >= 4.5:1 for both the darkest and the brightest measured pixel; without facts, the worst case
  (black and white pixels). The template draws the gradient from `a` at the text to a/3 at the
  far edge; text only sits where the full `a` applies.
- Template `HeroImmersive.astro` (via `HeroCompact layout="immersive"`): photo absolute behind
  the whole band, `object-position: var(--hero-focus)`, `srcset` with `sizes="100vw"`,
  `fetchpriority="high"`, eager. Desktop: text block bottom left over the gradient. Phone: the
  photo fills the band and the text sits at the bottom over the gradient. The vars come from the
  site stylesheet (theme css), never a style attribute (strict CSP).
- Reviewer, blocking: `hero-scrim-contrast` measured in the browser. Screenshot of the text box
  with the text made transparent; every pixel against the text color must give >= 4.5:1. pt-BR
  message: "Texto do topo sem contraste sobre a foto." Repair: none automatic (the scrim math
  should never fail); it goes through the cascade like any measured failure.
- LCP: measured locally with Lighthouse-style trace in Playwright on a phone profile for the
  immersive and fullbleed builds of the same business; immersive <= 2.5 s and not worse than
  fullbleed by more than 10 %.
- Test photos: 6 synthetic photos generated with sharp in the test (gradients and shapes:
  bright, dark, busy, square, wide, subject off-center). No real client photo.

## Approaches considered

1. Marker on the direction plus template switches (like `nameHero`). Rejected for 3a: draws
   are stored per identity, so leaving shapes out of the draw already keeps old sites intact.
2. Immersive as a hero-text mode of every variant. Rejected: it is its own composition.
3. **Chosen**: catalog retirement plus weights for 3a; a new hero variant for 3b with measured
   scrim and focus written into the config at build.

## Left to the builder

Exact gradient stops, the phone band height, the reviewer's pixel sampling step.

## Changes after the final review

- The scrim math targets 5:1 (4.5:1 plus a margin) and is measured on a per-channel color range, not on luminance extremes: a saturated pixel (pure blue) blends darker than a gray of the same luminance, so the gray model could pass at build and fail in the reviewer.
- The measured band is the bottom 70% of a 128 px copy (it was 55% of 64 px): the text block reaches higher on a phone and on a low crop.
- `withImmersive` re-checks the hero photo (strong, not portrait) and the logo on every build.
- `photoFrame` failing never drops the photo (`photoFrameOrNone`).
- `hero-arch` is drawn again instead of retired: retiring it shrank the heroes of beauty, health and professionals so far that the AI evaluation's redo distance fell under its 0.3 floor. For name-hero directions its photo is a rectangle in an offset frame (`framedArch`, `.hc-framed`); older directions keep the arch.

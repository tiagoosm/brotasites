# E56 PR 4: the block system (design)

Owner's brief: accessible, responsive primitive blocks; a deterministic renderer that guarantees
the CSP, contrast, mobile, focus and reduced motion; a composition (a section or a page) is a
schema-validated tree of blocks whose parameters stay inside ranges; the current variants become
ready recipes, which are also PR 3's safety composition; `docs/blocks.md`; tests for rendering,
4 states, a visual snapshot and axe. The owner set a standing rule to proceed without asking, so
the calls below are mine.

## Intent

PR 5 (pages) and PR 6 (creative AI, level 5) both need a way to describe a layout as data that
can be checked before it is drawn. Blocks are that vocabulary: the AI (PR 6) and the page builder
(PR 5) will emit block trees; only the renderer turns them into HTML, so every guarantee lives in
one place.

## Goals

- 14 primitives: `texto`, `titulo`, `imagem`, `grade`, `lista`, `citacao`, `faixa`, `cartoes`,
  `linha-do-tempo`, `tabela-precos`, `faq`, `horarios`, `galeria`, `chamada`.
- A closed Zod schema in `@brotasites/schema/blocks`: strict objects, enums and bounded integers
  only. No URL, CSS, class name, HTML or script field exists, so none can be produced.
- Tree limits: containers are `grade` and `faixa`, never empty; depth at most 3, enforced by a level-by-level schema (no recursion, so a hostile tree fails instead of exhausting the stack); at most 60 blocks per
  composition; a `faixa` cannot hold another `faixa`.
- A renderer in `packages/templates/src/blocks/` that maps every parameter to a fixed class name,
  builds links only from the business contact (wa.me, tel:, mailto:, the maps search, in-page
  anchors), and uses the site's tokens and tones, so contrast follows the AA-checked palette.
- Recipes: `recipeFor(section, content, ctx)` returns the block tree of a section. The 8 base
  variants of `sobre`, `servicos`, `como-funciona`, `diferenciais`, `galeria`, `depoimentos`,
  `faq` and `cta-final` are block recipes and the page draws them through the renderer. These are
  the safety composition PR 3 falls back to.

## Non-goals

- No schema 1.3 and no field in `SiteConfig` (PR 5). Compositions are not stored yet; recipes
  build them at render time from the 1.2 content.
- No AI emitting blocks (PR 6).
- `hero` and `contato` base variants stay Astro components for now. They carry bespoke behaviour
  (the door sign, the live "open now" status, the hero fitting), and the registry marks them as
  `component` recipes. The other 24 variants are `component` recipes too, until PR 6 composes
  with blocks.

## Anti-goals

- A block that lets data reach `style=`, `class=`, `href=` or a `<script>`.
- A visual regression on existing sites big enough for the reviewer or the e2e to notice.

## Approaches considered

1. **Blocks as Astro components with a Zod-validated tree (chosen).** One recursive renderer,
   class-only parameters, recipes as pure functions. It reuses the site's CSS tokens and the
   existing motion attributes. It is testable without a browser (recipes, schema) and with one.
2. Blocks as a JSON-to-HTML string renderer in TypeScript. It is simpler to unit test, but it
   would bypass Astro's image pipeline (`<Picture>`, AVIF/WebP) and escaping.
3. Rewriting all 34 variants as recipes now. This brings a large visual risk with no user gain
   before PR 6, so only the base variants move.

## Decisions

- **Parameters.** These are `columns` 1–4, `gap` s|m|l, `align` start|center, `emphasis`
  normal|strong, `size` for titles (2–5, mapped to `--step-*`), `ratio` for images
  (square|landscape|portrait|free), and `tone` for `faixa` (base|surface|inverse|brand). Text has
  maximum lengths matching the 1.2 content limits.
- **Links.** `chamada` carries an `action`: whatsapp, phone, email,
  directions or section, plus a section id. The renderer resolves it with `ctaLink` from
  `v12/lib/links.ts`.
- **Images.** These are referenced by `assetId`. A missing file renders nothing, and an image
  block whose file is missing is dropped. A `galeria` with no image left is dropped.
- **Hours.** `horarios` reads `business.openingHours` and emits the same `data-*` hooks
  `hours-client.ts` uses.
- **Prices.** Prices come only from content (the form); the gates of PR 3 still run on the
  rendered page.
- **Motion.** The renderer uses the existing `data-anim` attributes only, so reduced motion and
  the CSP behave as today.
- **Validation at render time.** Every recipe output is parsed by the schema in development and
  in tests. A recipe that produced an invalid tree is a bug that fails the build, not a silent
  fallback.
- **Lab.** `/blocos-lab` (only with `BROTASITES_LAB=1`, like the Motion Lab) shows every block in
  4 states: full, minimal, without images, and on the inverse tone. The e2e builds it and runs
  axe, a 320px overflow check, 44px targets, the CSP and a visual snapshot.

## Left to the builder

The exact CSS of each primitive, within the tokens; the order of recipe blocks that best matches
the old base variants.

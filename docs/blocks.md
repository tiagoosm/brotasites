# Blocks (E56 PR 4)

A section, and from schema 1.3 a page, can be described as a **composition**: a tree of
primitive blocks whose parameters stay inside closed ranges. Pages (PR 5) and the creative AI
(PR 6) will produce compositions. Only the renderer turns them into HTML, so every guarantee
lives in one place.

- Schema: `@brotasites/schema/blocks` (`packages/schema/src/blocks.ts`).
- Renderer: `packages/templates/src/blocks/` (`BlockNode.astro`, `BlockSection.astro`, `blocks.css`).
- Recipes: `packages/templates/src/blocks/recipes.ts`.
- Lab: `/blocos-lab`, built only with `BROTASITES_LAB=1`, like the Motion Lab.
- Design: `docs/superpowers/specs/2026-12-10-e56-pr4-blocks-design.md`.

## The catalog (14 primitives)

| Block | Content | Parameters |
|---|---|---|
| `titulo` | text (≤120), optional label (≤40) | `size` 2–5 (the type scale `--step-2…5`) |
| `texto` | text (≤800) | `emphasis` normal, strong or lead (lead lights up word by word) |
| `imagem` | `assetId`, alt (≤160) | `ratio` square, landscape, portrait or free |
| `grade` | children | `columns` 1–4, `gap` s/m/l, `align` start/center |
| `faixa` | children | `tone` base, surface, inverse or brand |
| `lista` | 1–12 items (≤120) | `marker` check, dot or number |
| `citacao` | text (≤300), author, optional context | none |
| `cartoes` | 1–12 cards: title, text, price, icon, photo | `columns` 1–4, `look` card or plain, `framed` (E59) |
| `linha-do-tempo` | 1–8 steps: title, text | none |
| `tabela-precos` | 1–24 rows: name, price, description | none |
| `faq` | 1–12 questions and answers | none |
| `horarios` | read from `business.openingHours` | `compact` |
| `galeria` | 1–12 photos | `layout` grid or mosaic |
| `chamada` | optional title, text, button label | `action` whatsapp, phone, email, directions or section (+ `section`) |

## Rules

- **Closed.** Every object is strict, and every parameter is an enum or a bounded number. No block
  has a URL, CSS, class, HTML or script field, so none can be produced. A tree with an unknown
  field is rejected.
- **Tree limits.** Only `grade` and `faixa` hold children, never zero of them. A tree nests at most 3
  levels (`MAX_DEPTH`) and holds at most 60 blocks (`MAX_BLOCKS`). A `faixa` cannot hold another
  `faixa`, even through a grid. The schema is built level by level, without recursion, so a hostile
  tree nested a thousand levels deep fails like any invalid input.
- **Links** are built only from the business contact by `v12/lib/links.ts`: wa.me, `tel:`,
  `mailto:`, the "Como chegar" map search, and in-page anchors. An action whose contact is
  missing falls back to the main contact, never to an empty link.
- **Facts.** Prices, hours and testimonials come only from the form. The blocks copy them and
  never invent them. The gates of E56 PR 3 still run on the rendered page.
- **Images** are the site's own files. A missing file draws nothing. A gallery left with no
  photo is dropped.
- **CSP.** The renderer writes no `style=` and no inline script. Parameters map to fixed classes
  in `blocks.css`. Motion uses the default choreography's `data-anim` attributes
  (`docs/default-motion.md`), so reduced motion and the CSP hold.
- **Contrast.** Every color comes from the section tone variables (`--bg`, `--fg`, `--fg-muted`,
  `--card`, `--button-*`) of the AA-checked palette.
- **Mobile.** Phones get one column. Cards go to 2 columns from 640px, and every column count
  applies from 900px. Long words
  wrap. Links, buttons and questions keep 44px targets.
- **Validation.** `BlockSection` parses every tree before drawing it. An invalid tree fails the
  build; it never ships.

## Recipes

A recipe is a variant written as a block tree, built from the 1.2 section content.

| Variant | Kind |
|---|---|
| `sobre-split`, `servicos-cards`, `como-funciona-steps`, `diferenciais-grid`, `galeria-mosaic`, `depoimentos-cards`, `faq-accordion`, `cta-final-band` | **blocks**: the page draws them through the renderer |
| `hero-split`, `contato-columns` and the other 24 variants | **component**: still Astro components (the hero fitting, the door sign, the live "open now" status); they move to blocks as the creative AI composes (PR 6) |

The base variants are the **safety composition** of the review cascade (E56 PR 3), so the
fallback site is drawn by blocks for every section except the hero and the contact.

## Page recipes (E56 PR 5a)

Schema 1.3 pages (`docs/schema-1.3.md`) are drawn by `pageRecipe(page, config)` in
`packages/templates/src/blocks/page-recipes.ts`, with the same primitives: catalog items as
`cartoes` (with photos) or `tabela-precos` (without), grouped by category; portfolio, team and
courses as `cartoes` (services, catalog, team and courses with a photo on any item are `framed`:
every card gets the same 4:3 frame, and an item without a photo shows its icon or initial there,
hidden on phones, so names, prices and buttons stay in line); before-and-after as a two-image `grade`; areas and brands as `lista`; the
about page's history, numbers and values. A catalog item can carry `order: true`: with the
business's WhatsApp it gets a "Pedir este item" button whose `wa.me` link the generator builds
(`orderLink`), never the AI.

## Layouts chosen by the art director (E56 PR 6b)

The AI never writes a block tree. It picks, per section, an arrangement from a closed list and two
bounded knobs (`identity.layouts`, `layoutSchema` in `packages/schema/src/v1.2/svg-path.ts`):

| Section | Arrangements |
| --- | --- |
| `sobre` | `split`, `split-invertido`, `empilhado` |
| `servicos` | `cartoes`, `tabela`, `lista`, `portas`, `porta-grande`, `portas-faixas`, `quadro-lado`, `quadro-topo`, `quadro-dupla` |
| `como-funciona` | `linha-do-tempo`, `cartoes`, `lista` |
| `diferenciais` | `cartoes`, `lista` |
| `galeria` | `mosaico`, `grade` |
| `depoimentos` | `cartoes` |

Doors (`portas`, `porta-grande`, `portas-faixas`, E63) turn 2 to 6 services into large blocks, solid
(`card`) or outlined (`plain`); each one is a single link to WhatsApp with the service's name,
"Pedir este item" where the trade takes orders and "Perguntar" elsewhere. Boards (`quadro-lado`,
`quadro-topo`, `quadro-dupla`, E63) set the first one or two of 3 or more services in very large type and
the others in compact rows. The order is the client's, and no label says "favorite" or "best seller".
With item photos, without WhatsApp (doors), or with too few or too many items, all of them fall back to cards.

`columns` is 1 to 4 (clamped to the number of items) and `look` is `card` or `plain`.
`layoutRecipe` (`packages/templates/src/blocks/recipes.ts`) builds the tree from the section's
own content, as the base recipes do, so every text, price and testimonial still comes from the
form: `tabela` lists the services with their prices, `lista` their names, `citacao` only the
client's real testimonials. A layout takes the place of the section's variant on the page. The
engine refuses a layout for a section that is not on the page or an arrangement the section does
not have; the reviewer's cascade drops every layout in its other and safety compositions.

This settles the concern recorded in PR 4: `citacao`, `tabela-precos` and card prices carry text,
but only recipes fill them, from the form, and the AI's output holds no text at all.
- The base-variant list lives in three places: `variants/index.ts` (`baseVariants`), the
  reviewer's `SAFETY_VARIANTS` and `recipes.ts`. Keep them equal until one derives from another.

## Tests

- `packages/schema/src/blocks.test.ts`: every primitive, unknown fields, out-of-range
  parameters, depth, count, a band inside a band, and a section action without its section.
- `packages/templates/test/blocks.test.ts`: the recipes, the registry against the catalog,
  missing photos, empty sections, prices copied only from the content, and testimonials only
  as given.
- `packages/templates/e2e/blocks.spec.ts` checks the Blocks Lab:
  - at 1280px and at 320px;
  - in the four mandatory states (good photo, weak photo, no photo, long text;
    `docs/art-direction.md`), plus minimal content and the inverse tone;
  - for every primitive drawn, missing photos dropped, the CSP with no inline style or script,
    axe, no sideways scroll, no clipped text, 44px targets with keyboard focus;
  - against a visual snapshot of the good-photo state (`e2e/blocks.spec.ts-snapshots/`; update
    it with `--update-snapshots` when the look changes on purpose).
- The 1.2 template e2e (`e2e/v12.spec.ts`, `e2e/variants.spec.ts`) runs on the fixture, whose
  base variants are now drawn by blocks.

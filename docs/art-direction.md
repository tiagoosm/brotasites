# Art direction and catalog

Goal: beautiful, unique sites that do not look AI-made. The quality ceiling is the catalog, not the AI. The AI composes within it; the beauty comes from the designed pieces.

This document is about client sites. The platform's own look is in `platform-design.md`.

## Originality rule

The references listed below are protected third-party work. NEVER copy their layout, illustration, brand or text. Extract principles and create original variants. Do not use characters, logos or brands of third parties. No "engraving"-style line illustrations this round (owner's decision).

## Personalities (5)

| Personality | Tendencies | Principle references |
| --- | --- | --- |
| acolhedor | cream and warm tones, soft or rounded serif, rounded corners, organic shapes, gentle motion | Drizzle, Hairdo |
| elegante | restraint, uppercase and thin serif, asymmetry, dark or neutral, slow fade | Dragon Capital, Stay Route, Ember & Oak |
| moderno | geometric sans, strong type scale, thin lines, tilted cards, giant name | Chainly, Corebit, Senti, Agentix |
| robusto | high contrast, black with a warm accent, heavy serif, seals | Barber Elite |
| ousado | flat saturated colors, fat fonts, seals, ribbons, waves | Food Ora, Swirlzy, Unmapped, Epidemic Sound |

## Principles that become tokens

- **Title:** high-contrast serif, wide grotesque or fat rounded font; one highlighted word by color, italics or underline; a large scale jump between title and text.
- **Color:** a warm neutral base and one strong accent; OKLCH palettes generated from the seed with guaranteed AA contrast.
- **Section rhythm:** alternating light, dark and accent; A-B-A and A-B-C patterns; a gradual dark-to-light transition (gradient) to mark a change of subject.
- **Image:** frame with an offset outline, tilted polaroid, stamp with a perforated edge, full-width strip, color block offset behind the photo, cut-out over the text (only with a suitable photo), CSS treatments (duotone, grain, mask).
- **Original SVG ornaments:** toothed seals and stars, hand-drawn arrows with a note in a handwritten font, tilted scrolling ribbons (pure CSS), waves, zigzags, drips, arches and a grid of thin lines, the business name huge and cut off in the footer, organic shapes (flowers, circles), a dotted line stitching the sections together, a grid of colorful rounded icons, a seeded gradient background with grain.
- **Fact-based ornament:** a "Desde {ano}" seal, the neighborhood name or the number of locations only appear if the client gave the data.
- **Handwritten label** above titles (open handwritten font) as a human touch.
- **Text that lights up word by word** for the "Sobre" manifesto (up to 30 words).
- **Large step numbers** in "Como funciona" using `position: sticky`, without hijacking the scroll.
- **Icon grid** for "Diferenciais": line icons from our own set.

## Typography

Locally hosted (woff2) open-license fonts, with the license checked in the official repository and recorded in `THIRD_PARTY_LICENSES.md`. Latin subset (Basic Latin and Latin-1, which cover every Portuguese accent).

Chosen in E3, all SIL OFL 1.1: Fraunces, Instrument Serif, DM Serif Display, Cormorant Garamond and Young Serif (serif titles); Bricolage Grotesque and Space Grotesk (sans titles); Fredoka and Baloo 2 (rounded titles); Manrope and DM Sans (text); Caveat and Kalam (handwritten labels). Playfair Display was a candidate but its name is a Reserved Font Name, and the OFL treats a subset as a modified version, so it was left out.

E56 PR 6a added ten more, all SIL OFL 1.1 from Fontsource 5.3.1 and none with a Reserved Font Name on its own name: Newsreader, EB Garamond and Bitter (serif titles, with italics); Archivo, Sora, Syne and Unbounded (sans titles); Nunito (rounded titles); Plus Jakarta Sans and Outfit (text, Outfit also titles). Lora was left out: its name is reserved. There are now 20 pairs, at least 6 per personality.

Font pairs (title + text + handwritten label) and the personalities each suits are in `packages/catalog/src/fonts.ts`. A title highlights a word in italics only when the title font has a real italic; otherwise it uses color or underline, since browsers fake a slanted italic.

## First families (this round): food, beauty, events and creatives

Styles to cover:

- Food: warm editorial (Drizzle's principle), playful and bold (Food Ora, Swirlzy), dark and sophisticated (Ember & Oak).
- Beauty: soft and warm (Hairdo), dark and sturdy (Barber Elite), restrained and elegant (Dragon Capital, Stay Route).
- Events and creatives: collage with stamps, polaroids and ribbons (Unmapped), tilted cards with handwritten notes (Chainly), flat color sections with italics (Epidemic Sound).

## Heroes (archetypes)

1. giant centered title + full-width photo strip
2. two columns with text and a framed photo
3. full-screen photo with a thin outlined title
4. typographic, over color or a gradient with grain (no photo)
5. grid of rounded blocks (bento)
6. giant title with a cut-out passing in front (requires a cut-out photo)
7. asymmetric, title anchored at the bottom left

Each variant declares `requires.photo: none | optional | required`. The system only offers variants whose requirement the client meets. A client without photos gets only the variants that need none, and those must be as good as the rest.

## Four mandatory states per variant

Every variant is tested with: good photo, weak photo (low resolution, badly framed), no photo, and long text (80-character name, 9 services, description at the limit). If any state looks bad or breaks, the variant does not enter the catalog.

## Tests for every variant

AA contrast, no sideways scroll at 360, 768 and 1280 px, no external request, weight within budget, `prefers-reduced-motion`, content visible without JavaScript, 44 px touch targets, no motion of its own (only `data-anim` attributes).

## References used (principles)

Food: Drizzle, Food Ora, Swirlzy, Ember & Oak. Beauty: Hairdo, Barber Elite, Dragon Capital, Stay Route. Events and creatives: Unmapped, Chainly, Epidemic Sound. Structure and finish: Ranty (floating card with differentiators), Corebit (growing frame, giant blurred name in the background), Agentix (large numbers, word in italics, counters), Senti (grid lines and arches), Solar Foods (blurred gradient), Uni (gradient with grain, handwritten labels, icon grid, FAQ accordion), Five Pathways (dotted line stitching the sections), Squarespace (dark-to-light transition), Rulebase (text lighting up by word, texture), Glide (grid of colored icons), Celestia Smiles (expandable cards; no 3D, no "before and after"). More references, with the principle taken from each one and where it maps to the personalities, are in `design-references.md`.

## What is left out

Review cards with stars, metrics ("12m+", "98%"), third-party logos, award and compliance seals as decoration, video backgrounds, 3D, WebGL, carousels pinned to the scroll, calculators, booking widgets, app mockups, protected characters, text over a photo without a computed darkening.

## Targets this round

Per family: 4 heroes. Shared sections: 3 variants each (sobre, servicos, como-funciona, diferenciais, galeria, depoimentos, faq, cta-final, contato). Before mass production, a taste calibration with the owner (see E6 in `PLAN.md`).

## The catalog in code (E3)

`packages/catalog` holds the tokens; the engine (E4) picks among them and the templates (E5, E6) read them as CSS variables.

- **Grammar** (`grammar.ts`): per personality, the weighted lists of type scales, shapes, patterns, dividers, ornament sets, photo treatments, rhythms and mark styles the engine may draw from.
- **Palettes** (`palette.ts`): OKLCH recipes per personality, light and dark where they fit, with the hue from the brand color or the seed. Every palette is forced to AA: text 7:1 when reachable and never under 4.5:1, muted text and button text 4.5:1, buttons and ornaments 3:1 against the page. When the client chose colors, each direction treats them its own way (E59, "Brand colors" below). "Do seu jeito" keeps them exactly (`exact-brand.ts`, E57): neutrals (chroma 0.012 or less) take the background, surface and text; button text is #FFFFFF or #111111; contrast is fixed by moving the neighbors (the background toward white or black, then the light or dark mode when the personality allows it and the client did not force it), never the chosen colors. A chosen color that cannot reach 3:1 becomes a band color (a filled band with readable text on top) or a detail color, never body text.
- **Type scales** (`scale.ts`): 4 modular scales with fluid `clamp()` sizes from 360 to 1280 px, a large title-to-text jump and a display step for the giant name.
- **Shapes, patterns, rhythms, marks, motion**: radius sets; CSS-only patterns; section tone sequences (base, surface, inverse, brand, all pairs already AA); monogram styles with initials from the meaningful words of the name; the single motion preset of `default-motion.md`.
- **Dividers and ornaments** (`dividers.ts`, `ornaments.ts`): inline SVG built from geometry (seals, stars, sparkles, flowers, blobs, a hand-drawn arrow, waves, zigzags, drips, arches, thin grids, a dotted thread). Inline because the sites' CSP (`img-src 'self'`) blocks `data:` URIs. They carry no text: a fact such as "Desde 1998" is written over a seal by the template, only when the client gave it.
- **Photo treatments** (`treatments.ts`): offset frame, color block, polaroid, perforated stamp, tilt, duotone, grain, arch and circle masks, in plain CSS. The masks need a good photo.
- **Gradient backgrounds** (`backgrounds.ts`): seeded color spots with grain, every color checked against the text color. The grain is a small SVG file (`GRAIN_SVG`) the generator writes into each site.
- **Specimen**: `pnpm --filter @brotasites/catalog specimen` writes `packages/catalog/dist/specimen/index.html` with every font pair, palettes, ornaments, dividers and patterns.

Hero and section variants are not in the catalog yet: they arrive with the variant factory (E6).

## The identity engine (E4)

`packages/engine` turns the form answers into the 3 directions of a round, with no AI and no network.

- **Seed:** name, city, category and round, normalized (case, accents, spaces), so the same answers always give the same directions and a redo (round + 1) gives new ones.
- **Directions:**
  - The ids `fiel-a-marca`, `evolucao` and `contraste` never change; the labels the client sees are "Do seu jeito", "Um passo além" and "Outro caminho" (E57).
  - `fiel-a-marca` starts from the first feeling (or the first personality of a starting point, below) and keeps the client's brand color as the primary when it reads on the page.
  - `evolucao` uses the second feeling and turns the hue 25 to 60 degrees.
  - `contraste` takes a third personality, the opposite light mode when it has one, and a hue 120 to 240 degrees away.
  - Since E62 those hue turns apply only to a color read from the logo or the photos: without one, the hue comes from the climate (below).
  - When the client chose colors (E59), those hue turns do not apply: each direction has its own color rule ("Brand colors" below), and `contraste` always takes the opposite light or dark of `fiel-a-marca`, whatever its personality or the photos ask. Besides the 0.45 design distance, the 3 palettes keep `MIN_PALETTE_DISTANCE` (0.06, `paletteDistance`: OKLCH distance per role, weighted by the area it covers). The 3 also have 3 different font pairs: the engine redraws a repeated one and an AI proposal that repeats one is sent back.
- **Starting points (E62, `starting-points.ts`):** trades that ask for the same feel share a group (a clinic, a therapist and a gym are three), and each group has 3 to 5 trios of personalities. The round's seed picks one. The client's feelings come first and the trio fills only what is missing, so the 3 directions always start from 3 personalities. The art director gets the trios as suggestions in `<starting-points>` (never on a redo).
- **No hero twice in a round (E62):** the engine leaves out the looks the round already shows while another fits, and sends back an AI proposal that repeats one. `hero-split` and `hero-arch` count as one look (`heroLook`). On a redo with "Layout diferente", what the client refused stays out even if a look then repeats.
- **Color climates (E62, `catalog/src/climates.ts`):** when the client chose no color, each direction's page is one of its personality's 4 to 6 climates, light and dark: a palette recipe with the hues its buttons may take. The first ones are the recipes from before E62; acolhedor gained pages that are not cream, robusto cool ones. A logo or photo color still gives the hue, and "Do seu jeito" takes a page where the logo color stays exact (unless the asked mode has none). `contraste` takes the opposite mode of the first direction, unless the photos read as dark or bright (then it is free) or the client asked for "Mais claro" or "Mais escuro" (then all 3 follow).
- **Rules between the 3 palettes (E62, `engine/src/round-colors.ts`, only without chosen colors):** at most one cream page with a serif title, one near-black page with a bright color, and one palette in the usual color of the trade (`typicalHues`, per family); button colors at least 30° apart (`MIN_ROUND_HUE_GAP`); `paletteDistance` of at least 0.08 (`MIN_ROUND_PALETTE_DISTANCE`). The engine redraws each direction up to 48 times and, when the first two leave no color for the third, the whole round up to 4 more times. For home services and automotive the first two directions also avoid a pink or purple button (`suitsTrade`, E63), which reads as another trade: a wish given up when nothing else fits, never applied to a logo's color, to chosen colors or to `contraste`. The art director picks the climates; the engine looks for a hue that fits and sends the answer back when none does. A permanent test holds all of this for every category, with logo colors, dark and bright photos and the "Mais claro" and "Mais escuro" chips. In a redo the distance from the earlier rounds comes first: under 2% of redo rounds may break one of these rules, with the usual warning for the team.
- **No loose shapes (E62, owner's choice of 2026-12-24):** new directions draw no ornament, seal, pattern or generated piece, only straight or slanted section edges, plain monograms and photos with ordinary corners (no arch). `hero-bento` and `hero-collage` are retired because their small tile was only that. Without a photo the hero is a color field with the business's initial. The shapes stay in the catalog, so a stored direction or a published site never changes.
- **Choices:** every token comes from the catalog grammar of the direction's personality, with its weights. Variants and photo treatments that need photos the client does not have are never offered. A client with a logo gets the "logo" mark; otherwise a monogram style.
- **Distance:** designs are compared on weighted features (personality, font pair, hero, scale, shape, divider, photo treatment, rhythm, mark, light or dark, and the primary hue). 0 is the same design, 1 nothing in common. The 3 directions must be at least 0.45 apart, and each must be at least 0.3 from every site of the same family in the same city. A direction that misses is redrawn with a sub-seed (still deterministic), up to 24 times (48 without chosen colors, E62); if none reaches it, the best one is kept with a warning for the admin.
- **Redo (E41, `redo.ts`).** A redo used to change only the seed; with the same feelings and brand color, round 2 looked like round 1. Now every round after the first gets every direction of the earlier rounds of the site (`previous`, rebuilt from the identities in `site_directions`) and:
  - keeps `MIN_REDO_DISTANCE` (0.45) from each of them;
  - differs from each of them on at least 2 **visible** axes: the primary hue (35° or more), light or dark, the font pair, the hero, the personality (`visibleDifferences`);
  - rotates personalities: at least 2 of the 3 did not appear in the round right before (`redoPersonalities`; the catalog order is rotated by round);
  - follows the client's chips (`RedoFeedback`, `packages/schema/src/v1.2/redo.ts`): "Mais sóbrio" (elegante or robusto, no ousado), "Mais clássico" (elegante or acolhedor, no ousado), "Mais moderno" (moderno or ousado, no acolhedor), "Mais colorido" (ousado, moderno or acolhedor, light mode, no elegante), "Mais claro" (light), "Mais escuro" (dark wherever the personality has it), "Layout diferente" (heroes and section variants not used before, when the catalog has others) and "Outras fontes" (font pairs not used before, when the personality has others). The chips go into the seed, so the same answers, round and chips give the same directions.
  - `fiel-a-marca` keeps the brand color: in a redo it changes the other axes (fonts, hero, ornaments, mode, rhythm).
  - Same 24 attempts; if no attempt meets the rules, the best one is kept and the admin sees "ficou parecida com uma rodada anterior". Round 0 draws exactly as before.
  - `composeDirections` checks the AI's proposal against the same rules and rejects a repeat with the reasons (then the AI retries once, then the engine).
- **Fingerprint:** 16 hex characters from the features, stored in `design.identity.fingerprint`.
- **Uniqueness registry:** an interface with an in-memory version. The platform stores it in a Supabase table in E10. The approved direction is recorded at approval, before publishing, so drafts count.
- **Lock:** approving a direction copies its identity into the site and locks every identity field. Afterwards only overrides change the look: colors that keep AA (or are pulled to the nearest passing ones on request) and font pairs that suit the personality.
- **Provider:** `EngineProvider`, with `DeterministicEngine` as its implementation. The AI art director (E8) will sit behind `AiProvider` and fall back to the engine.

Until the variant factory (E6) ships real heroes and sections, the engine is tested with stand-in variants and 30 fictional businesses (10 each of food, beauty, events and creatives).

## The 1.2 template (E5)

`packages/templates/src/v12` renders 1.2 configs; 1.1 configs still render with "classico" until the platform moves to 1.2 (E10). `astro.config.ts` picks the page by `schemaVersion` (alias `@site-page`), so a site only ships its own CSS.

- **Tokens:** the identity (with the client's overrides) becomes `/assets/site.css`, with the font faces, color, type, radius and motion variables, the section tones, the pattern, the gradient and the photo treatment. Fonts are copied from the catalog into `/fonts/<id>/` with their `OFL.txt`; the grain is `/assets/grain.svg`. No Google Fonts and no network at build time.
- **CSP:** no inline `style` or `<style>`, no inline scripts other than the JSON-LD data block, no `data:` URIs. Stylesheets and scripts are files.
- **Base variants**, one per section, for every family and personality, listed in the catalog and mapped to components in `src/v12/variants/index.ts`: `hero-split`, `sobre-split`, `servicos-cards`, `como-funciona-steps`, `diferenciais-grid`, `galeria-mosaic`, `depoimentos-cards`, `faq-accordion`, `cta-final-band`, `contato-columns`. Without a photo the hero shows a seeded gradient with an ornament, plus a "Desde" seal only when the client gave the year. A gallery whose photos are missing is left out.
- **Photos** are `assets/<assetId>.<ext>` next to the config. They go through Astro's image pipeline at 480, 800, 1280 and 1920 px, in AVIF and WebP with a JPEG fallback.
- **Tested** in `e2e/v12.spec.ts` at 1280 and 360 px:
  - the page is served under the Worker's CSP;
  - no external request;
  - at most 8 KB of JS (gzip);
  - no sideways scroll at 360, 768 and 1280 px;
  - axe (WCAG A and AA);
  - content visible without JavaScript and at once with reduced motion;
  - 44 px touch targets;
  - "open now" and today's hours;
  - fonts with their licenses.

  Lighthouse on the fixture: mobile 98 performance and 100 accessibility and SEO; desktop 100 in every category.
- **Search and speed (E63), 1.2 and 1.3 sites:**
  - Structured data has one source, `v12/lib/json-ld.ts`: the schema.org type of the trade (`categoryTypes`, then the family's; a plain `LocalBusiness` in doubt, and always when the client named the trade), the week as filled in (closing before opening means the next day), the phone or else the WhatsApp number, and the city even without a fixed address. Never a rating, a review or a price range.
  - An inner page's title is "Page | Business, City", without the city past 65 characters or when the name already has it.
  - The title and text fonts are preloaded, so lines do not jump when they arrive.
  - Budget per page, checked in `e2e/v13.spec.ts` (so in CI): 45 KB of compressed text (HTML, CSS, JS), 170 KB of fonts, 260 KB of images on the fixture, layout shift under 0.1. Lighthouse itself is measured by hand: it would be a new dependency.

## The variant factory (E6)

34 variants, listed in `packages/catalog/src/variants.ts` (what each suits and needs) and drawn by `packages/templates/src/v12/variants/` (HTML and CSS only, motion through `data-anim`):

| Section | Variants |
| --- | --- |
| hero | Since E62: `hero-split`, `hero-poster` (no photo needed), `hero-feast` and `hero-arch` in every family (arch for acolhedor, elegante and ousado), `hero-fullbleed` (good photo only; every family but professionals), `hero-immersive` (below). Retired: `hero-bento`, `hero-collage` |
| sobre | `sobre-split`, `sobre-manifesto`, `sobre-card` |
| servicos | `servicos-cards`, `servicos-menu` (food, beauty), `servicos-list` |
| como-funciona | `como-funciona-steps`, `como-funciona-cards`, `como-funciona-path` |
| diferenciais | `diferenciais-grid`, `diferenciais-split`, `diferenciais-ribbon` |
| galeria | `galeria-mosaic`, `galeria-polaroids`, `galeria-grid` |
| depoimentos | `depoimentos-cards`, `depoimentos-quote`, `depoimentos-notes` |
| faq | `faq-accordion`, `faq-columns`, `faq-split` |
| cta-final | `cta-final-band`, `cta-final-poster`, `cta-final-stamp` |
| contato | `contato-columns`, `contato-card`, `contato-split` |

Heroes per family in E6 (E62 has its own list, first row of the table):
- food: 6 (`hero-feast`, `hero-split`, `hero-poster`, `hero-fullbleed`, `hero-bento`, `hero-collage`);
- beauty: 4 (`hero-split`, `hero-poster`, `hero-fullbleed`, `hero-arch`);
- events and creatives: 6 (`hero-split`, `hero-poster`, `hero-fullbleed`, `hero-arch`, `hero-bento`, `hero-collage`).

Rules every variant follows:
- **Weak photos:** a photo under 1200 px on its long side is "weak" (`isStrongPhoto`). Variants show it smaller (a framed print) instead of stretching it.
- **Missing photos:** every variant that can be offered without photos has an intentional no-photo state: gradient, ornaments, or a ribbon of the services' names. A gallery with no photos leaves the page.
- **Facts only from the form:** seals and blocks show only facts the client gave (founding year, city, services).
- **Readable text:** text never sits on a photo. Light-on-dark and dark-on-light sections use the palette pairs that are already AA.

How variants are checked:
- **Four states:** `node packages/templates/scripts/variant-states.mjs --out <dir> --hero <id> --sobre <id> ...` renders any variants in the four mandatory states (good photo, weak photo, no photo, long text) at 360 and 1280 px, with an `index.html` to compare them.
- **Matrix e2e:** `e2e/variants.spec.ts` builds a matrix of fixture sites that together use every variant, each with another personality and light mode, and checks every site at 360 and 1280 px: no sideways scroll, axe (WCAG A and AA, contrast included), no CSP violation, and 44 px touch targets.

Taste calibration: the food hero, "sobre" and "serviços" were rendered and sent to the owner before the rest was produced (see `docs/owner-steps.md`, "Decisions to review").

## Blocks (E56 PR 4)

Sections can be described as trees of primitive blocks with bounded parameters; the base variants of 8 sections are now block recipes drawn by one renderer. The catalog, the limits and the rules are in `docs/blocks.md`; the four mandatory states above are tested on every block in the Blocks Lab.

## Generated pieces and block layouts (E56 PR 6b)

Two more freedoms for the art director, both closed. **Motifs and pieces are off since E62** (no ornaments); layouts stay. A direction may ask for a motif for its ornaments; when its set does not have it, a piece is reused from the bank or drawn once per round, through the path grammar and the SVG sanitizer, and drawn in place of the set's first ornament (`docs/catalog-promotion.md`, "Generated pieces"). A direction may also arrange the blocks of up to six sections differently (`identity.layouts`, `docs/blocks.md`, "Layouts chosen by the art director"), so the 3 directions differ in structure and not only in color and type. Both are optional: sites without them render as before.

## Tuning, harmonies and color blindness (E56 PR 6a)

Besides the catalog's ids, each direction now carries continuous values, `identity.tuning`, each inside the personality's own range (`packages/catalog/src/tuning.ts`; the schema holds the outer bounds):

| Key | Schema bounds | What it changes |
| --- | --- | --- |
| `density` | 0.8 to 1.2 | Vertical spacing of sections. |
| `display` | 0.9 to 1.15 | Size of the hero and display titles. |
| `radius` | 0 to 1.5 | Multiplies the shape's corner radii (pills stay pills). |
| `asymmetry` | 0 to 1 | Offsets the section heads on wide screens (from 900 px). |
| `ornament` | 0 to 1 | Strength of patterns and ornaments. |
| `motion` | 0 to 1 | Entrance distance and duration; reduced motion still turns it off. |
| `sectionOrder` | optional | The home's sections between the hero and the closing ones, in order. The first one is what the page is about: the engine gives each direction of a round another subject (services, gallery with photos, about, differentials) while the site has one free, and the art director is told to (E63). |

An elegant site is never dense, a bold one never still: the ranges per personality say so, and the engine refuses a tuning outside them. The values become CSS variables in the site's stylesheet (`tuningVariables`), never inline styles. A section order that moves the hero, the closing call or the contact is ignored.

The accent follows a color harmony chosen per direction (`analoga`, `complementar`, `triade`, `dividida`, `monocromatica`, weighted per personality). Every palette is then checked for the three common color blindnesses (protanopia, deuteranopia, tritanopia, Machado matrices, OKLab distance): the primary must stay apart from the accent (0.08) and from the background (0.06). When the primary and accent merge, the accent's lightness is stepped until they part; as a last resort the accent becomes the text color, kept only when that helps. This also applies to a second brand color the client gave: telling the two colors apart for every visitor comes first, the hue stays. A primary close to the background is left to the AA rule (3:1). AA contrast is enforced before and after.

Variety before and after: `docs/ai-evals/variety-2026-12-10.md`.

## Brand colors (E57, E59)

The colors the client chose (up to 3, `brand.brandColors`) are treated differently in each direction (`packages/catalog/src/brand-treatments.ts`), in every round:

| Direction | Rule | What it does |
|---|---|---|
| `fiel-a-marca` | `exact` | The same hex, in the roles below, on near-gray neutrals. |
| `evolucao` | `evolved` | The primary keeps the hue of the 1st color (6° to 11° away, 15° at most) in another lightness and chroma; the background and bands are tinted with a neighbor hue; the accent is the 2nd color moved the same way, or an analogous color (30°). Yellows turn toward orange, never green. A black, white or gray brand stays near gray. |
| `contraste` | `contrast` | The opposite light or dark of `fiel-a-marca`, with a chosen color exact and visible. In order: two chosen colors that read together, one as the page and the other as its buttons and bands; one chosen color as buttons and bands on a deep (or pale) base, in the hue of another chosen color or the complement of its own; the chosen color as the page itself, when it cannot be a button there. |

If the client asked for "Mais claro" or "Mais escuro", all 3 follow it and `contraste` changes the base or the leading color instead of the mode. The logo, the header and the footer follow the logo in all 3 ("Logo" below). A direction or a site made before E59 keeps its colors: the marker (`features.brandRule`, `brand.colorUsage.rule`) exists only on new ones.

- Exact colors: the same hex, whatever the round. Extracted colors (logo, photos) are used only when the client chose none.
- Roles (`primary`, `support`, `detail`): the 1st is the primary, the 2nd the accent, the 3rd a detail color (`--color-detail`, the ornaments of surface bands).
- Uses (schema 1.3, `brand.colorUsage`, recorded only for a direction marked `features.exactBrand` or `features.brandRule`, so a site approved before E57 never changes look on a rebuild): `text` (4.5:1 or more on the background), `button` (3:1), `band` (the primary under 3:1: filled bands and buttons with text on top) or `decorative` (details only).
- Display words that use the primary (HeroArch, HeroFeast) read `--color-primary-text`: the primary when it reaches 3:1, else the text color.
- Color blindness: when the primary and the accent merge for a color-blind reader (`cvdMerge`), the colors are still kept; the templates never use color as the only signal (links and buttons carry text and shape).
- The reviewer's check "Cor da marca alterada" (`brand-color`, high) holds a 1.3 site with exact colors that moved (the other two rules only leave a note, `brand-rule`); the repair puts them back and fits the neighbors again. A client's own color change that breaks AA is repaired around the brand colors too (`applyOverrides` with `brandColors`), never by darkening a pale primary.
- The choice screen shows "Suas cores" on a direction that holds the colors: each chosen color with its hex and, when it cannot be text, where it will appear. The others show the palette and one line (`brandNote`): *Parte das suas cores, em outros tons.* or where the client's color went, e.g. *#DC2626 nos destaques, sobre um fundo novo.*

## Logo (E57 PR 2)

- **Measured, never changed.** The cleaning step measures the logo after the matte (`LogoFacts`, `packages/generator/src/image-pipeline.ts`): its background (`solid` with the hex, `transparent`, or `complex` with the border color), its content (tone `dark`, `light` or `mixed`, and the main color), its aspect and its shape (`wide` from 2.5:1, `square` up to 1.3:1, else `regular`). The logo is never recolored or redrawn; the matte only removes an empty uniform margin around it.
- **The header follows the logo** (`logoHeader`, `packages/catalog/src/logo-header.ts`):
  - a solid background: the header takes that hex, so the logo sits on its own color (a near-white solid on a light site keeps the site header);
  - a transparent background: the first of background, surface, text, primary, accent, #FFFFFF, #111111 where the logo's main color reaches 4.5:1, else black or white;
  - a complex background (a photo, a gradient): the site header, with the logo on a plate (`.mark-plate`, 6 px padding, the theme's medium radius).
  - The header text is #111111 or #FFFFFF, whichever reads best (pure black on a mid-tone where neither reaches 4.5:1); the button is the primary when it reaches 3:1 on the header, else the text color. The phone menu panel takes the same colors.
- **Sizes by shape:** wide 40 px high (at most `min(220px, 52vw)` wide), square 48 px, regular 44 px; the footer doubles them. The file is resized to that height, never above its own, so a small logo is not blown up.
- **Footer:** when the footer color does not suit the logo (under 4.5:1 for its main color, or a solid logo off its own color), the logo sits on a tile of the header color (`.mark-tile`).
- **A logo without letters** (`brand.logo.hasText === false`, from the `logo_style` answer, on all 3 directions whatever the font confidence) shows the business name beside it.
- **"Do seu jeito" headings:** the library font closest to the logo's letters (the `logo_style` task, `docs/ai-and-reviewer.md`) replaces the heading font of `fiel-a-marca` only when the answer's confidence reaches 0.7 and a font pair of the same personality uses it. The product never says it is the logo's own font. "Outras fontes" undoes it like any font choice.
- **Low resolution:** a logo under 200 px on its longest side (or a wide one under 88 px high) gets the notice "A logo é pequena e pode aparecer pouco nítida. Se tiver uma versão maior, prefira ela."
- **Only new directions:** a direction drawn after E57 PR 2 is marked `features.smartLogo`; its build stores the facts and the decision in `brand.logo` (schema 1.3). Directions drawn before keep their header exactly.
- The reviewer's check "Logo com contraste ruim no cabeçalho" (`logo-header`, high) re-derives the decision on the final palette and blocks a mismatch; the repair re-derives it.

## The business name in the header

`packages/templates/src/v12/lib/header-name.ts` and `.has-name` in `site.css`, on every 1.2 and 1.3 site whose header shows the name (no logo, or a logo without letters). The name wraps only between words. On phones, when its longest word does not fit beside the menu and the contact button, in this order:

1. the contact button wraps to two lines;
2. the name shrinks;
3. under 14 px beside a mark, the monogram is hidden, or the logo (28 px high) goes above the name;
4. under 12 px, the name takes a row of its own, above the menu and the button.

Only a word wider than the whole screen at 12 px is broken. Widths are estimated at build time from the heading font (`headingWidthEm`) and a table of letter widths; re-measure the table when a font is added. Checked by `e2e/header-name.spec.ts` at 320, 360 and 390 px in the three directions.

The large name in the footer (`.mark-named`) follows the same rule on every screen: it goes under its mark when its longest word does not fit beside it, and shrinks (never under 12 px) when that word is wider than its column, with the `.fit-wN` class of the titles (E60). The footer's columns are narrow on a computer, so the same file also checks 768, 1024 and 1280 px.

## Compact hero (E57 PR 3)

New 1.3 sites (`design.heroText: "compact"`, written by `formToSiteConfig13`) get a hero that is image and composition, with little text. Sites without the marker (every 1.2 site and stored 1.3 sites) render the old hero exactly.

- **Limits** (`HERO_LIMITS`, `packages/schema/src/v1.3/hero.ts`): title up to 7 words and 48 characters; subtitle up to 100 characters and one sentence; one main button plus an optional secondary link; at most 3 tags; no paragraphs or lists. The AI copy, the engine's fallback text, the schema and the reviewer use the same rules (`heroTextIssues`, `shortenHero`).
- **Tags** (`heroTags`, `packages/templates/src/v12/lib/hero-compact.ts`): only facts the client gave, in this order: neighborhood (or city), "Desde <ano>", the hours summary; empty ones are dropped, the line is left out when none is left. The AI never writes them. No live "aberto agora" line: the contact section carries it.
- **Text block** (`HeroText.astro`): tags, a strong title, one sentence, the button. The title's cap (`heroTitleCap`, classes `hero-cap-28` to `hero-cap-52`) comes from its length and the heading font's measured width (`headingWidthEm`, `packages/catalog/src/font-widths.ts`, also the CSS variable `--heading-width`): up to 52 px for 18 characters or fewer, 44 px up to 32, 40 px above; the title keeps to 2 lines (3 when longer than 18 characters) and its longest word fits the 27rem column whole, so a wide display font (Syne, Unbounded) shrinks instead of cutting a word. The caps are fixed in px whatever the type scale, so a dramatic scale cannot push the text past 45%. A new catalog font needs its width measured (a test checks every font has one).
- **Seven layouts** (`HeroCompact.astro`, one per hero variant): on a computer the text is one column of at most 27rem and the image or art takes the rest (at least 55% of the width), the hero filling the first screen up to 52rem high. A strong photo is drawn full (duotone or grain only); a weak photo becomes a small print on the art; poster keeps a brand band; bento adds a tile; collage overlaps a piece; feast adds the link "Ver o que tem" to the services. On phones the text comes first and the image is capped at about 38% of the screen height, so the button stays on the first screen.
- **Without a photo** (`HeroArt.astro`; since E62 only the color and the initial): the brand color field with the site's pattern, a large piece from the bank or the monogram, never an empty gradient (`.gradient-bg` is not used).
- **Measured by the reviewer:** `hero-text-area` (text over 45% of the hero's height at 1024 px or more) and `hero-first-screen` (the button past 740 px at 480 px or less), both on `.hero-compact` only (`docs/ai-and-reviewer.md`).
- **Name hero (E58 PR 2):** new directions draw only the business name, big and exact, one line of the client's own services (or the category, in lowercase) and the button: no tags, no tagline written by the AI, no promise. The name keeps to 2 lines, drawn smaller when long. The text block stays under 40% of the hero on a computer. Rules in `docs/schema-1.3.md`, "Name hero".

## Photos and the immersive hero (E58 PR 3)

- **Rectangular photos only for new directions.** The arch, arch mask, circle mask, polaroid, stamp and tilt treatments (`ROUND_OR_TILTED`, `packages/catalog/src/treatments.ts`) are out of every family's picks, and the `galeria-polaroids` variant is retired (`retired: true`: never drawn again, still rendered for a stored direction that has it, so a published site never changes). A test draws 200 directions and finds none of them. `hero-arch` stays in the draw: retiring it left beauty, health and professionals with two heroes for the elegant, warm and bold personalities, and a redo could no longer find a direction visibly different from the first round (the AI evaluation's `minRedoDistance` fell from 0.30 to 0.26). Since the name hero (`design.heroText: "name"`, every new direction) its photo is a plain rectangle with a thin frame offset behind it (`.hc-framed`, a shadow in the tone's ornament color); a direction drawn before keeps its arch.
- **Immersive hero (`hero-immersive`).** The photo fills the hero with a gradient in the theme color under the text. It is drawn in about 1 of 4 or 5 eligible directions, at most once per round since E62 (`IMMERSIVE_SHARE` 0.22, `packages/engine/src/directions.ts`). Eligible only when the hero photo is strong and horizontal or square (never portrait), the family is one where a place or a product photographs well (food, beauty, events and creatives, automotive, home services, education, health, retail) and the logo does not need a light background (`logoNeedsLight`: dark marks on a transparent or light ground). The subject sets the crop, and the gradient's strength comes from the light measured under the text (`docs/schema-1.3.md`, "Immersive hero"); the reviewer measures the text on the rendered page (`hero-scrim-contrast`).
- **Load:** the photo is the page's largest paint, served with `srcset` and `fetchpriority="high"` like the fullbleed hero. Measured on 17/12 on a phone profile (412x823, 4x CPU, 150 ms RTT, 1.6 Mbps, 5 cold loads, same synthetic photo): LCP median 1.44 s for the immersive hero against 1.46 s for fullbleed.
- **Test photos:** six synthetic photos made in code (`SYNTHETIC_PHOTOS`, `packages/generator/src/synthetic-photos.ts`: bright, dark, busy, square, subject on the left, portrait), never a client's photo.

## Footer (E57 PR 4)

1.3 configs built since this PR carry `design.footer: "rich"` and get `FooterRich.astro`; 1.2 sites and stored 1.3 configs keep `Footer.astro` unchanged.

- **Style** (`footerStyle`, `packages/templates/src/v12/lib/footer.ts`): one of two per personality, picked by the seed (`<seed>|footer`): elegante centered or columns; acolhedor columns or compact; moderno giant or compact; ousado and robusto giant or columns. All four styles are on the inverse tone, because the logo tile of PR 2 is measured against it; they differ by layout:
  - *columns*: brand, pages, contact and hours in four columns on the computer, two on a tablet, one on the phone;
  - *centered*: the brand on top, the groups centered under it;
  - *compact*: the same groups with tighter spacing;
  - *giant*: the columns plus the business name edge to edge, cut at the bottom (aria-hidden, as before).
- **Content** (`footerPlan`): only the client's facts. The brand column has the mark, the tagline when there is one, and Instagram and Facebook as 44 px icon links named "Instagram de <nome>". The pages column is the 1.3 site map (none for a one-page site). The contact column has WhatsApp, phone and email, then the address with "Como chegar" for a fixed address, or "Atendemos: ..." for a service area. Hours are the weekly rows, or the one-line summary. The bottom bar has © year and name, the professional registration when there is one, and "Voltar ao topo".
- **Call band**: "Vamos conversar?" with the site's main contact, only on a page without a closing call (`cta-final` off), so a page never asks twice.
- **Left out on purpose**: legal links (client sites have no legal pages and collect nothing) and a BrotaSites credit (no watermark on client sites, decision of 2026-10-25).
- **Checked by** `packages/reviewer/test/e2e/footer-build.test.ts`: the four styles at 360 and 1280 px, with no overflow, cut text, touch target, contrast or axe finding.

### Unified footer (E58 PR 4)

Configs built from the form since E58 PR 4 carry `design.footer: "unified"` and draw the same `FooterRich.astro` with the class `footer-unified`; stored `"rich"` configs keep the layout above.

- **Fonts, the cause of the mismatch.** Measured read-only on three locally built sites (fraunces-manrope, young-serif-dm-sans, space-grotesk-manrope; production had no published site to read): the footer text was in the body font, but the column titles ("Páginas", "Contato", "Horários") came in the pair's handwriting label font (Caveat or Kalam), uppercase and tracked, because `.footer-heading` read `var(--font-label)`. No other footer text used a third family. The fix: column titles use `--font-body` in every rich footer (a bug, so stored configs get it too) and `--font-heading`, in the heading weight and normal case, in the unified one. The reviewer blocks any footer text outside the two fonts (`footer-font`, `docs/ai-and-reviewer.md`).
- **Logo colors (`LogoBrand.footerColors`, `packages/templates/src/v12/lib/theme.ts`).** With `brand.logo`, the footer takes the logo header's background, text and button colors (`.site-footer.logo-footer`), so the logo sits on its own ground and needs no tile. Only when the header text keeps 4.5:1 on its background and the button label 4.5:1 on the button; otherwise the footer stays on the inverse tone with the tile. When the header is the site background, a thin rule parts the footer from the last section.
- **Order and spacing.** The groups come in reading order, brand, contact, hours, pages, then the social icons as their own group: one column on the phone, two on a tablet, and on the computer brand (with the icons under it), contact, hours and pages, the contact column the widest. One spacing scale (`--footer-space`, `--footer-gap`; tighter in the compact style) replaces the per-style margins. The bottom bar keeps room for the floating WhatsApp button.
- **Checked by** the same e2e file: the four styles in the logo's colors at 360, 768 and 1280 px with no overflow, cut text, touch target under 44 px, contrast, axe or `footer-font` finding; the inverse tone without a logo; the phone order; no footer link under the WhatsApp button.

## Rich sections (E57 PR 5)

1.3 configs built since this PR carry `design.sections: "rich"` (`formToSiteConfig13` writes it); the body gets `sections-rich` and every section variant and block recipe raises its finish. 1.2 sites and stored 1.3 configs without the marker keep the earlier markup.

- **Tones** (`richTones`, `packages/templates/src/v12/lib/theme.ts`): the closing call takes the brand tone (the client's color as the direction's rule leaves it), except the poster, which paints its own gradient on the base tone; its neighbors move off that tone; the rest alternate base and surface after the hero, so no two sections in a row share a tone.
- **Identification**: each section has a short handwritten label (`richLabel`, `packages/templates/src/v12/lib/rich.ts`: "Nossa história", "O que fazemos", "Passo a passo", "Por que a gente", "Fotos", "Quem já veio", "Dúvidas", "Vamos lá", "Fale com a gente"; the business name elsewhere), a title one step larger and more space above and below.
- **Pieces**, only from the client's facts: ordinals on steps and differentials (the order of the items, never a statistic), the price the client typed in a pill, "Pedir este item" by WhatsApp on each service or menu item (`ordersItems`: only food and retail businesses, whose items are things to buy, and only with WhatsApp; a consultation or a haircut is booked, not ordered, and some councils limit how services are advertised), "Desde <ano>", "<cidade>/<UF>" with icons and the professional registration (no icon, so it never reads as a badge) in About, a large quote mark on real testimonials, an ornament from the set when a block section has no photo, the gallery's first photo at twice the size.
- **Depth and states**: cards (the catalog's and the blocks' `.b-card` and `.b-quote`) with a shadow tinted by the text color, a focus ring on the card that holds the focus, and a 2 px lift on hover (with `transform`, which the entrance animation leaves alone) only under `prefers-reduced-motion: no-preference`. Reveals keep the default choreography (at most 900 ms, `docs/default-motion.md`).
- **Checked by** `packages/reviewer/test/e2e/sections-finish.test.ts`: every catalog section variant (its 1st, 2nd and 3rd per section) under two personalities, and the fixture's own pages, score at least 4 on the finish rubric at 360 and 1280 px with no text running into other text (`docs/ai-and-reviewer.md`, "Finish rubric"); a long menu price stays on the phone screen.

## Fitted titles (E60)

A wide heading font (Syne, Unbounded) broke words inside section and card titles ("Que / m som / os"): the type scale sized them, never their column. 1.3 configs of directions drawn since E60 carry `design.titles: "fit"` (`features.fitTitles`, `forDirection`); the body gets `titles-fit` and `TitleText.astro` draws each title at the size its variant asks for, or smaller until its widest word fits whole. No hyphenation; a title that already fits does not change. Stored configs keep their size.

- **Width of a word:** `wordWidthUnits` (`packages/catalog/src/font-widths.ts`), an upper bound per letter, times the font's `headingWidthEm`. The mean alone, which the hero uses with 10% of slack, is not enough here: "Quem" in Syne is 48% wider than it. Re-measure both when a font is added; `title-fit-build.test.ts` checks the bound against every heading font.
- **Limit:** a word past 32 mean characters (about 25 letters) still breaks, so no title becomes unreadable.

## End of E57 (2026-12-13)

Before and after, with the same tools as the E56 baselines: `docs/ai-evals/e57-comparison-2026-12-13.md`. Contact sheets in `docs/ai-evals/baseline-2026-12-13/` (`critique.md` compares them with `baseline-2026-12-11/`), with a logo sheet (`logos.jpg`, `logos.json`: one business per synthetic logo case of PR 2, `pnpm --filter @brotasites/jobs contact-sheet --logos`). In short: the simulated critic's mean went from 98 to 100, the grave problems from 3 to 0, and distinct palettes fell from 111 to 79 by design (the client's colors stay exact).

## Fine finish (E63)

Small defects a visitor reads as careless, measured on 117 directions by the polish checks (`docs/ai-and-reviewer.md`, "Polish checks") and put right for directions drawn since (`features.fineFinish`, `design.finish: "fine"`, body class `finish-fine`). Older directions are drawn as they were.

| Before | Since |
| --- | --- |
| Icons by position (bread and cake at a garage) | The icon of the item's own words, else one that suits any item of the family (`iconForItem`, `packages/schema/src/v1.3/finish.ts`) |
| The tag repeats the title, or says "Cardápio" at a salon | `sectionLabel` (`v12/lib/fine.ts`): another tag, or none |
| The asymmetry moved the title and left the content behind | One left edge for every section, wide ones included; the asymmetry is the empty space on the right |
| The poster call: title on the left, button in the middle | Both centered |
| Photo grids with holes | Full rows for any count (`galleryTiles`): rows of 3 and 2 ("grade") or wide and narrow pairs ("mosaico") |
| The header's button in two lines | One line; on a phone, one word for the same contact ("WhatsApp", "Ligar") |
| Square buttons on the "sharp" shape | At least 12 px of corner on every button (owner's rule); cards and photos keep the shape |
| "Pedir" or a price stretched across the row, or one against the other | Each on its own line, as wide as its words |
| The button touches the top of the window when the menu has its own row | Air above and below it |
| The large footer name cut by the screen | Wraps between words and shrinks to its widest one |
| A section that only links to its page | It names the first four items and says how many more, or starts the client's text (`teaserIntro`) |
| An about that repeats the hero's line | Left out of the page plan (`repeatsHero`) when it has no photo, nothing of its own and no edit by the client |
| h1 to h3 on a subpage | A heading for screen readers between them |

Not behind the marker, so it reaches every 1.2 and 1.3 site on its next build: WhatsApp links open with a first line written ("Olá! Vi o site de vocês e quero saber mais."). It changes no look and states no fact.

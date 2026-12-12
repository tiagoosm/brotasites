# E57 PR 2: smart logo (design)

Owner's standing rule: no questions; every call below marked **(call)** is mine.

## Intent

Today a logo is dropped into a white or tinted header as an image. A logo designed on black
shows up as a black rectangle after its background is removed badly or kept; a white logo
disappears on a light header; a wide wordmark and a tiny square icon get the same 44 px height;
the headings ignore the letters the client already uses. The client should see their logo look
as it does on their storefront: on its own color, readable, the right size, and with headings
in a close relative of its letters.

## Goals

1. Facts about the logo, measured at upload/build (`logoEvidence` extended): background
   (solid with its hex, transparent, or complex/photo), content tone (light, dark, mixed) and
   its main color, aspect, pixel size and a low-resolution flag, whether it has text.
2. Header and footer brand block follow the logo:
   - solid background: the header takes exactly that color; links and the button adapt;
   - transparent: the header color is picked (among the site header, the palette's neutrals,
     the brand colors, white and black) at 4.5:1 or more against the logo's main color;
   - complex or photo: a rounded plate with padding, never cropped;
   - white JPEG: the white is removed (the existing matte) and the header keeps the site color
     when the logo reads on it, else it goes white.
   The color holds in the sticky header, the phone menu and the footer brand block.
3. Size limits by shape (wide, square, small), never distorted, alt text kept.
4. `logo_style`: a cheap vision task (`AI_MODEL_LOGO_STYLE`, logged in `ai_calls`) classifies
   the letters (serif, sans, slab, script, condensed, display; weight; uppercase) and picks the
   closest heading font of the library. Above a confidence bar it sets the headings of the
   "Do seu jeito" direction and is stored as `brand.fontMatch` with confidence and reason.
   Never claims it is the same font; low confidence keeps the personality's pair; the "Outras
   fontes" redo chip undoes it.
5. A blocking measured check "logo com contraste ruim no cabeçalho", in the reviewer and the
   cascade.
6. Tests with synthetic logos: solid black, solid white, transparent dark, transparent light,
   gradient, photo, very wide, square, tiny.

## Non-goals / anti-goals

- Never redraw, recolor, crop or vectorize the logo (CLAUDE.md AI rules). The plate pads; the
  matte only removes a uniform border-connected background, as today.
- Never say in product copy that the heading font is the logo's font.
- 1.2 sites and sites approved before this PR never change look (anti-goal: a rebuild of a
  live site moves its header color or font).
- No real AI call in tests; the simulated model answers low confidence.

## Approaches

1. **Facts in the config, decision by a shared pure function (chosen).** The build measures the
   logo and stores the facts plus the header decision in `brand.logo` (schema 1.3, optional).
   `logoHeader(facts, palette)` in the catalog decides; templates read the stored decision; the
   reviewer re-derives and checks it. One rule, three readers, deterministic.
2. Templates decide at render from facts alone. Rejected: the reviewer would need template code
   to know what was drawn, and the check would repeat the rule.
3. CSS-only (`mix-blend-mode`, filters). Rejected: changes the logo's colors (forbidden) and is
   not measurable.

## The how (calls)

- **Background kinds (call):** the source has alpha and its border is mostly transparent →
  `transparent`; the existing matte removed a uniform border color → `solid` with that hex (the
  logo file stays transparent, so a solid header of the same hex looks identical, without a
  halo); otherwise `complex`. The matte itself is unchanged, so an approved site's logo file
  never changes.
- **Content:** luminance and the largest color bucket of the opaque pixels after the matte.
  `tone`: dark under 0.35 relative luminance, light over 0.6, else mixed. `color` is the
  largest bucket.
- **Low resolution (call):** longest side under 200 px, or height under 88 px for a wordmark
  (the header shows it at 44 px on 2x screens). The client sees a pt-BR note on the page: "A
  logo é pequena e pode aparecer pouco nítida. Se tiver uma versão maior, prefira ela."
- **Has text:** from `logo_style` (vision); `null` when it did not run. Used by the header: a
  logo without text shows the business name beside it; with text, or unknown, the logo alone
  (today's behavior).
- **Header decision (`logoHeader`, catalog):**
  - `solid`: if the logo's main color reads at 4.5:1 on the site's own header background (and
    the solid color is white or near-white: the JPEG-white case), keep the site header;
    otherwise the header takes the solid hex exactly.
  - `transparent`: the first candidate at 4.5:1 against the main color, in order: the site's
    header background, `palette.surface`, `palette.text`, `palette.primary`, `palette.accent`,
    #FFFFFF, #111111; failing all, #000000 or #FFFFFF, whichever is higher (one always reaches
    4.5:1).
  - `complex`: the site header stays; the logo goes on a plate whose color is the logo's
    average border color, with 6 px padding and the shape's radius.
  - Header text: #111111 or #FFFFFF, whichever reads better (4.5:1). Button: the primary when it
    reaches 3:1 on the header, else the header's text color with the header color as its label.
  - Mixed content (two-tone logos): the check uses the main color; a logo whose second color
    fails is still the client's own design.
- **Footer brand block (call):** the same background as a rounded tile behind the mark, only
  when the footer's own background does not satisfy the rule. PR 4 redesigns the footer and
  keeps this tile.
- **Sizes (CSS):** wide (aspect ≥ 2.5) height 40 px, max width min(220px, 52vw); square
  (aspect ≤ 1.3) height 48 px; others 44 px; footer at twice those. `object-fit: contain`, width
  auto; a low-resolution logo is never shown larger than its own pixels.
- **Old sites (call):** directions drawn from now on carry `features.smartLogo: true` (the
  marker pattern of PR 1). The build writes `brand.logo` and `brand.fontMatch` only for those;
  templates without `brand.logo` render exactly as before.
- **logo_style (call):**
  - Runs in the directions job, once per site and logo (cached by the image hash and prompt
    version), before the draw. Image: the cleaned logo as a PNG of at most 512 px.
  - Answer: `{ hasText, letters: { class, weight, uppercase }, fontId, confidence, reason }`;
    `fontId` from the library's heading fonts (enum); `reason` in pt-BR, one sentence, for the
    team.
  - Rules over the answer: an id whose class does not fit the letters (e.g. script → a sans)
    drops the confidence to 0; confidence ≥ 0.7 applies.
  - Applying: in the `fiel-a-marca` direction only (the one that follows the client's brand),
    pick a font pair of the direction's personality whose heading is that font; if none, the
    match is recorded with `applied: false`. The other directions keep exploring.
  - Stored in the direction's `features.fontMatch`, so the build copies it into
    `brand.fontMatch` without a second call.
  - Cost: one small image and about 900 tokens on the cheap model, under US$ 0.01 per site
    (to verify with real `ai_calls` rows).
- **Plumbing:** `MODEL_TASKS` gets `logo_style`; the migration widens `ai_calls_task_check`;
  `.env.example`, `scripts/launch/requirements.mjs` and the Custos panel ("Estilo da logo").
  `AiDirector.ask` gains optional images.
- **Check (reviewer, `logo-header`, high, blocking):** on a 1.3 config with `brand.logo`:
  the stored header differs from what `logoHeader` derives, a `complex` logo without a plate,
  or the logo's main color under 3:1 on the surface it sits on. Fix `logo-header`: re-derive
  the decision (and the plate fallback). Configs without `brand.logo` skip it.

## Left to the builder

Exact CSS selectors, the test logos' drawing code (sharp, generated in the test, never a client
image), names of helpers.

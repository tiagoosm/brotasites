# E56 PR 6b: generated pieces and composition by blocks (design)

Second half of E56 PR 6 (the first, 6a, brought the brief, tuning, fonts and harmonies). The
owner gave the scope and a standing rule to proceed without questions; every call below not
written in the brief is marked **my call**.

## Intent

Give the art director the last two freedoms of level 5 without opening a path for invented
facts, unsafe markup or a site that looks broken:

1. **Pieces (`assets`)**: when the catalog's ornaments lack the motif a direction asks for, the
   AI draws one abstract SVG piece. It is validated, fingerprinted and kept in a bank so the next
   site that asks for the same motif reuses it. The owner can retire a piece from the panel.
2. **Composition by blocks (`layouts`)**: per section, the AI picks how the PR 4 blocks arrange
   that section's own content (cards, price table, list, timeline, split, mosaic and so on).

## Goals, non-goals, anti-goals

- Goals: more varied sites; every output checked by deterministic code before it reaches the
  renderer; invalid output falls to the engine (directions) or is simply not used (pieces).
- Non-goals: free AI code (`AI_CODE_VARIANTS` stays off); free-text blocks written by the AI;
  photos; heroes and contact as blocks (they keep their components); the visual critic (PR 7).
- Anti-goals: a piece that draws a person, a product, the place or the logo; a block that shows a
  price, testimonial or fact not in the form; a published site that changes by itself.

## Approaches considered

- **Pieces as raw SVG text from the model, then sanitized.** Most freedom, but parsing hostile
  markup is where sanitizers fail. Rejected.
- **Pieces as structured parts (chosen, my call).** The model answers the same shape as the
  catalog's own ornaments: a list of up to 12 parts, each a path `d` with fill or stroke. The
  path is parsed by a strict grammar (absolute commands only, coordinates inside the 100×100
  box). The SVG is then written by our own `ornamentSvg`, with `currentColor`, no text, no
  `url()`, no `foreignObject` possible by construction, and the written SVG still goes through a
  sanitizer (allow-list of tags and attributes, size cap) before it reaches a page.
- **Blocks as free trees from the model.** The block schema allows text fields; a free tree could
  carry an invented price or testimonial that only the page gates would catch (docs/blocks.md,
  "Before the AI composes"). Rejected.
- **Blocks as layouts over the form's content (chosen, my call).** The model picks an
  arrangement and bounded parameters per section; `layoutRecipe` builds the block tree from the
  section's own content, the same way the PR 4 recipes do. Facts can only come from the form.

## The design

### Motifs

A closed list of abstract motifs (my call): `estrela`, `flor`, `onda`, `arco`, `grade`,
`circulo`, `gota` (covered by catalog ornaments, each tagged) and `espiral`, `folha`,
`losango`, `raio`, `trama` (no catalog ornament: these are what the AI may draw). The art director
chooses one motif per direction, or `nenhum`.

### Where a piece comes from

For a direction with a motif, in order:

1. The direction's ornament set already has an ornament with that motif: nothing is generated.
2. The bank has an active piece with that motif for that personality: it is reused (no cost).
3. Otherwise the `assets` task draws one (model `AI_MODEL_ASSETS`, metered), at most one new
   piece per round (my call: cost). Rejected twice, the direction keeps its catalog ornaments.

### Gates of a piece

- Parts: 1 to 12; each path `d` up to 1200 characters, only `M L H V C S Q T A Z` (absolute),
  numbers inside −10…110 (arc radii up to 110, rotation ±360, flags 0/1); stroke width 0.5–6;
  dash as up to 4 numbers. At most 400 commands in all.
- The written SVG passes `sanitizeSvg`: only `svg` and `path`, only the attributes our writer
  uses, no `url(`, `script`, `foreignObject`, `href`, event handler or entity; at most 8 KB.
- Fingerprint: SHA-256 of the canonical parts, 16 hex characters. A piece with the fingerprint of
  a retired one is refused.
- What cannot be checked by code (does it look like a person or a product?): the prompt forbids
  it, the motifs are abstract, the parts are few, and PR 7's visual critic will look at the
  page. Recorded as a known limit.

A piece that passes the gates enters the bank (`generated_assets`) as active, with its
fingerprint, motif, personality, model, prompt version and the site that asked for it.

### Using a piece

The piece is copied into the direction's identity (`identity.ornamentPiece`), so a site never
depends on the bank: retiring a piece stops its reuse, and sites that already have it keep it
until their client changes the look (no published site changes by itself). The `Ornament`
component draws the piece in place of the set's first ornament.

### Layouts

`identity.layouts`: optional, per section among `sobre`, `servicos`, `como-funciona`,
`diferenciais`, `galeria`, `depoimentos` (my call: the sections whose content maps onto blocks
without new text):

| Section | Arrangements |
| --- | --- |
| sobre | `split`, `split-invertido`, `empilhado` |
| servicos | `cartoes`, `tabela`, `lista` |
| como-funciona | `linha-do-tempo`, `cartoes`, `lista` |
| diferenciais | `cartoes`, `lista` |
| galeria | `mosaico`, `grade` |
| depoimentos | `cartoes` |

Parameters: `columns` 1–4 and `look` card or plain. A layout replaces that section's variant.
The renderer clamps columns to the item count and keeps phones at one column. The engine refuses
a layout for a section that is not on the page or an arrangement the section does not have.

### The safety paths

The cascade's other composition and safety composition (E56 PR 3) drop both `layouts` and
`ornamentPiece`: the fallback site is the catalog's own.

### Owner's panel

`/admin/catalogo` gains "Peças geradas": each piece drawn, with motif, personality, date and how
many sites asked for it, and a button "Aposentar" (and "Reativar"). `docs/catalog-promotion.md`
records that generated pieces enter the bank after the gates without the owner's approval, and
that he retires them from the panel; new variants still need his approval.

### Measurement

Prompt versions: `art-director-2026-12-10.3` (motif and layouts) and `assets-2026-12-10.1`. The
variety report adds distinct layouts and pieces, measured with the simulated director.

## Left to the builder

The exact path parser, the bank's Supabase store, the admin route shape and the simulated
model's pieces and layouts.

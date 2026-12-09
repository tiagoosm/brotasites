# Art direction improvement plan

## Problem

The catalog is currently too generic because the engine mostly combines family defaults, personality, a few brand colors and isolated form answers. It does not yet combine enough visual evidence to decide what a specific business should look like.

The result can be technically valid and still feel unrelated to the business. This is a composition and evidence problem, not a problem solved by adding one phrase or category to a prompt.

## Logo background bug

A logo with a solid background can currently look like a separate rectangle in a header or footer. Logos must not preserve a visible square when the source image has a uniform edge background.

The image pipeline now supports logo-only matting:

- detect a uniform color connected to the four borders;
- remove only connected edge/background pixels;
- crop the remaining visible mark;
- keep ordinary photos unchanged;
- return whether the logo background was removed.

This is conservative: it does not remove every pixel of a repeated internal color. It only treats pixels connected to the border as the likely background.

## Real improvement: visual evidence brief

Every generated site should receive a closed visual brief derived from real evidence:

```text
logo
  extractedColors
  typographyStyle
  strokeWeight
  shapeLanguage
  density
  dominantSymbols
  confidence

photos
  subjects
  paletteMood
  density
  light
  framing

category
  visualConventions
  whatToAvoid

brandAnswers
  feelings
  selectedColors
  description

catalog
  availablePersonalities
  variants
  fontPairs
  motifs
  treatments
```

The brief must contain catalog ids or closed enums. It must not contain generated URLs, code, CSS or freeform instructions that bypass the engine.

## Logo analysis

The logo is evidence, not a full design instruction.

The next version should inspect a logo through a small deterministic preprocessor plus one vision-model call constrained to a JSON schema:

- `typography`: serif, sans, rounded, condensed, handwritten, mixed, unknown;
- `stroke`: thin, medium, heavy, unknown;
- `shape`: angular, soft, geometric, organic, unknown;
- `density`: sparse, balanced, dense, unknown;
- `energy`: quiet, practical, premium, energetic, rebellious, unknown;
- `motif`: monogram, symbol, wordmark, seal, lettermark, mixed, unknown;
- `background`: transparent, light, dark, colored, unknown;
- `confidence`: 0 to 1.

Low-confidence values must be ignored. The engine chooses catalog tokens from this evidence and never copies or redraws the logo.

## Photos

Photos are at least as important as logos.

The pipeline should classify the visual role of uploaded photos:

- subject: people, class, equipment, products, interior, exterior, food, animals, detail;
- framing: close, medium, wide;
- light: bright, neutral, low-key;
- palette mood: warm, cool, neutral, saturated;
- motion: active, calm;
- strong or weak.

This evidence determines the hero and section variants instead of the current generic fallback.

## Category-level visual conventions

A category profile should describe evidence and preferences, not a fixed template:

- permitted personalities;
- typical contrast level;
- useful hero variants;
- useful section variants;
- preferred rhythm;
- good and bad motifs;
- photo requirements;
- copy vocabulary;
- proof needed for claims.

Example:

```text
artes-marciais
  permitted: robusto, ousado, moderno
  usefulPhotos: people, class, equipment
  usefulHeroes: fullbleed, split, poster, bento
  avoid: soft pastels, playful scallops, generic wellness warmth

padaria
  permitted: acolhedor, elegante, robusto
  usefulPhotos: products, interior, people
  usefulHeroes: feast, split, fullbleed, poster
  avoid: corporate SaaS grids
```

The profile is a soft weighted preference. The client's feelings, logo, photo evidence and unique facts can override or redirect it.

## Composition score

Every generated composition should be scored against three inputs:

1. Brand fit:
   - logo language;
   - extracted colors;
   - typography style;
   - selected feelings.

2. Business fit:
   - category profile;
   - subject in photos;
   - service and factual content.

3. Distinctness:
   - minimum distance between the three directions;
   - minimum distance from neighboring sites;
   - minimum distance from previous rounds.

The AI proposes composition ids, but the engine owns the final palette, AA contrast, valid variants, identity lock and minimum distances.

## Catalog expansion

Improvement should come primarily from the catalog, not by asking the AI to invent layouts.

Before adding variants for every category, build matrices for:

- no photo;
- weak photo;
- strong photo;
- long business name;
- no logo;
- black logo;
- white logo;
- horizontal logo;
- square logo;
- transparent logo;
- short and long text;
- light and dark mode;
- 360, 768 and 1280 px.

Every hero and section variant needs:

- family support;
- category support;
- personality support;
- photo requirement;
- evidence preference;
- version;
- blind-test score;
- promotion/retirement state.

## Blind test

The blind test kit should be divided by:

- category;
- whether there is a logo;
- whether photos are strong;
- whether input is thin or complete;
- whether the brand color was selected.

Raters should judge fit before asking for subjective taste:

- does the page look like this business;
- is the logo handled without a square;
- does the category feel recognizable;
- is the composition generic;
- is the hierarchy readable;
- is there invented or unrelated visual language.

A variant or category profile should only become the default after it improves fit in the blind test. It should not be promoted because it looks popular for one sample.

## Implementation sequence

1. Logo matting and logo metadata.
2. Business and logo visual evidence schema.
3. Photo subject, light and framing analysis.
4. Category visual profiles stored as versioned catalog data.
5. Composition scoring in the engine.
6. Expanding the variant matrix using blind-test failures.
7. Admin visibility for fit findings and rejected compositions.

This sequence increases quality without turning the AI into the owner of layout or brand identity.

## Implementation status

The first deterministic layer is implemented:

- logo dominant colors;
- uniform logo-background removal;
- logo background-crop metadata;
- photo dominant colors;
- photo light, saturation and orientation;
- photo quality and strong-photo status;
- evidence sent to the engine and the art director;
- strong-photo colors used as palette fallback;
- majority photo light used as a light/dark preference;
- explicit client feedback still overrides photo-derived mode.

Photo subjects, logo typography attributes and category profile weights remain to be implemented.

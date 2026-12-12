# E57 PR 1: exact brand colors (design)

The owner opted out of questions for E57 ("pode prosseguir direto"), so every call below is mine
and marked as such.

## Intent

A client who typed their brand colors must see those exact colors in all 3 directions. Today
"Evolução" turns the hue 25 to 60 degrees and "Contraste" 120 to 240 degrees, and the contrast
floors move the primary's lightness, so the client often does not recognise their own brand
(the Soldiers case: military red, black and yellow came back as other reds and a beige). The
directions must differ by layout, type, personality, light/dark mode and how the colors are
distributed, never by the hue or lightness of a color the client chose.

## Goals

- The client's chosen hex stays byte-for-byte (uppercase) in every direction: 1st color =
  `primary`, 2nd = `accent` (support), 3rd = detail (decorative).
- Background, surface, text and muted text are neutrals (chroma at most 0.012, with the brand
  hue as a hint), never a brand color moved.
- Contrast is reached by moving the neighbors: background lightness, then the mode when the
  personality allows it; `onPrimary` is black or white, whichever reads better.
- A color that cannot be text (4.5:1) is used as a band, button, large element or ornament,
  and this is recorded in `brand.colorUsage` (schema 1.3 only).
- The CVD gate stays. When the client's own primary and accent merge for a color-blind
  visitor, the colors stay, color is never the only signal, and the merge is recorded.
- Logo-extracted and photo colors are used only when the client chose none.
- Choice screen: a "Suas cores" row with each color and a note when one is decoration only.
- A blocking measured check "cor da marca alterada" in the reviewer, repaired by the cascade.

## Non-goals

- No change to 1.2 sites or to approved or published sites: their stored palettes stay, and
  the check only runs on configs that carry `brand.colorUsage` (written from now on).
- No change to the palette shape (`paletteSchema` stays 1.2's) and no change to direction ids.
- No change when the client chose no colors: hue shifts and harmonies work as today.

## Anti-goals

- A brand color silently moved by any later stage (contrast repair, the reviewer's
  `repairColors`, the cascade) would make the feature a lie; the check exists for that.
- Light text on a pale brand color, or a pale brand color as small text.

## Approaches

1. **Exact mode inside `generatePalette` (chosen).** A new `exactBrand` option: neutrals from
   the recipe with capped chroma, brand colors placed as they are, then a new
   `fitAroundBrand` that only moves neighbors. One place, used by directions, the art
   director's `compose` and the calibration; the old path is untouched for no-color clients.
2. Post-process: keep today's palettes and overwrite primary/accent afterwards. Rejected: the
   neutrals would keep the moved hue tints and `enforceContrast` would move the brand again.
3. Store brand roles in the identity palette (a `detail` role). Rejected: changes the 1.2
   palette schema that approved sites validate against.

## Decisions (mine)

- **Exact mode trigger:** `input.brandColors` non-empty. `effectiveBrandColors` returns the
  chosen colors alone when there are any, else logo plus strong photo colors (as today).
- **Direction options in exact mode:** `hueShift` 0 and `keepBrandColor` true for all 3;
  "Contraste" still flips the mode and takes the opposite personality; "Evolução" keeps the
  second feeling. The variety comes from the other axes (`MIN_DIRECTION_DISTANCE` 0.45 is
  reachable without hue: categorical weights add to 0.86).
- **Neutrals:** the recipe's lightness, chroma `min(recipe, 0.012)`, hue = primary's hue
  (a gray primary uses the personality's neutral hue). The `ousado` tinted background becomes
  neutral in exact mode, on purpose.
- **`fitAroundBrand` order:** (1) `onPrimary` = `#FFFFFF` or `#111111`, whichever has more
  contrast on the primary, `#000000` if neither reaches 4.5; (2) text and muted text by
  lightness on the neutrals, as today; (3) if the primary is under 3:1 on the background, move
  the background (and surface) toward white or black, keeping their order; (4) if still under
  3:1 and the personality allows the other mode, redraw in the other mode; (5) otherwise keep
  it: the primary is a "band" color. The accent is never moved.
- **Primary as text:** two hero variants color a display word with `--color-primary`. A new
  derived token `--color-primary-text` is the primary when it reaches 3:1 on the background,
  else the text color; those two variants use it. For every palette made before E57 the
  primary already reaches 3:1, so the token equals the primary and nothing changes.
- **`colorUsage` (schema 1.3 `brand.colorUsage`, optional):** `{ colors: [{ hex, role:
  "primary"|"support"|"detail", usage: "text"|"button"|"band"|"decorative" }], cvdMerge:
  boolean }`. Usage: `text` at 4.5:1 on the background, `button` at 3:1, `band` for a primary
  under 3:1 (filled areas with `onPrimary`), `decorative` for a support or detail color under
  3:1. Written by the build job (`apps/jobs/src/pipeline.ts`) when the approved palette holds the chosen
  colors exactly; a direction drawn before E57 gets none, and keeps its look.
- **Detail color:** emitted as `--color-detail` for 1.3 sites with a 3rd color and used for
  the ornaments of `surface` sections (`--ornament: var(--color-detail, var(--color-accent))`).
  Without it the fallback is the accent, so 1.2 sites render the same.
- **CVD:** `fixCvd` does not move a brand accent; the merge goes to `cvdMerge`. Templates
  pair color with text or shape: buttons and the WhatsApp, phone and email actions carry
  labels, the current menu item is underlined (`v13/nav.css`). Running-text links are not
  underlined everywhere; making them so belongs to PR 5 (sections), not here.
- **Labels (ids unchanged):** "Do seu jeito" (fiel-a-marca), "Um passo além" (evolucao),
  "Outro caminho" (contraste). The owner's examples "Fiel e clássica / moderna / ousada"
  describe the personality, but the first direction follows the client's feeling (it can be
  "ousado") and "Contraste" takes the opposite one, so those labels would often be false.
  Mine say what each direction is in every case. Updated in CLAUDE.md, the choice screen, the
  form's last step, the FAQ, the stem excerpt, prompts and docs.
- **Check "cor da marca alterada":** in `checkConfig`, for a 1.3 config with
  `brand.colorUsage`: the identity palette's primary (and accent, when a 2nd color exists)
  must equal the chosen colors, and `colorUsage` must list every chosen color. High severity,
  measured, `fix: repair-colors`; `repairColors` restores the brand colors with
  `fitAroundBrand` instead of `enforceContrast` for these configs. Client overrides after
  approval are the client's own choice and are not checked.

## Tests

100 combinations (light, dark, neon, gray, pastel, near-white, near-black, 1/2/3 colors,
CVD-failing pairs, yellow, black, military red) x 3 directions: exact hex kept, AA pairs pass,
`colorUsage` consistent; plus the Soldiers trio. Unit tests for `fitAroundBrand`, the label
map, the schema field, the check and the repair; e2e for "Suas cores" on the choice screen.

## Left to the builder

Exact copy of the "Suas cores" note; the taste baseline is updated with `--update` because the
look of colored sites changes on purpose.
